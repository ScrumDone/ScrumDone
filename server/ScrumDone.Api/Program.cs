using Amazon.Runtime;
using Amazon.S3;
using FluentValidation;
using MicroElements.AspNetCore.OpenApi.FluentValidation;
using MicroElements.OpenApi.FluentValidation;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;
using Scalar.AspNetCore;
using Scrumdone.Api.Services;
using ScrumDone.Api.Data;
using ScrumDone.Api.Hubs;
using ScrumDone.Api.Middleware;
using ScrumDone.Api.Services;
using ScrumDone.Api.Validators;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowFrontend",
        policy =>
        {
            policy.WithOrigins(builder.Configuration["Frontend:BaseUrl"]
                ?? throw new InvalidOperationException("Frontend:BaseUrl is not configured."))
                  .AllowAnyHeader()
                  .AllowAnyMethod()
                  .AllowCredentials();
        });
});

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("LocalConnection")));

builder.Services.AddHostedService<ExpiredReportsCleanupService>();
builder.Services.AddHostedService<DeadlineReminderService>();

builder.Services.AddControllers();
builder.Services.AddSignalR();

builder.Services.Configure<SchemaGenerationOptions>(o =>
{
    o.SetNotNullableIfMinLengthGreaterThenZero = false;
    //o.RuleFilter = rule => !rule.HasCondition; // <- uncomment this
});

builder.Services.AddIdentityCore<User>(options =>
{
    options.User.RequireUniqueEmail = true;
    options.Password.RequireDigit = true;
    options.Password.RequiredLength = 8;
    options.Password.RequireNonAlphanumeric = true;
    options.Password.RequireUppercase = true;
})
.AddRoles<IdentityRole<Guid>>()
.AddEntityFrameworkStores<AppDbContext>()
.AddSignInManager<SignInManager<User>>()
.AddDefaultTokenProviders()
.AddApiEndpoints();

builder.Services.AddAuthentication(IdentityConstants.ApplicationScheme)
    .AddCookie(IdentityConstants.ApplicationScheme, options =>
    {
        options.Events.OnValidatePrincipal = SecurityStampValidator.ValidatePrincipalAsync;

        options.Events.OnRedirectToLogin = context =>
        {
            context.Response.StatusCode = StatusCodes.Status401Unauthorized;
            return Task.CompletedTask;
        };
        options.Events.OnRedirectToAccessDenied = context =>
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            return Task.CompletedTask;
        };
    })
    // needed or all requests return 500 on block
    .AddCookie(IdentityConstants.ExternalScheme)
    .AddCookie(IdentityConstants.TwoFactorRememberMeScheme)
    .AddCookie(IdentityConstants.TwoFactorUserIdScheme);

builder.Services.TryAddScoped<ISecurityStampValidator, SecurityStampValidator<User>>();
builder.Services.Configure<SecurityStampValidatorOptions>(o =>
    o.ValidationInterval = TimeSpan.Zero);

builder.Services.Configure<DataProtectionTokenProviderOptions>(options =>
{
    options.TokenLifespan = TimeSpan.FromHours(2);
});

builder.Services.AddAuthorization();

builder.Services.AddValidatorsFromAssemblyContaining<ValidatorAssemblyMarker>();
ValidatorOptions.Global.DefaultRuleLevelCascadeMode = CascadeMode.Stop;
// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi

builder.Services.AddScoped<IValidatorRegistry, ServiceProviderValidatorRegistry>();

builder.Services.AddOpenApi(options =>
{
    options.AddFluentValidationRules();
});

builder.Services.AddRouting(options => 
{
    options.LowercaseUrls = true;
});

builder.Services.Configure<StorageOptions>(builder.Configuration.GetSection("Storage"));

builder.Services.AddSingleton<IAmazonS3>(sp =>
{
    var o = sp.GetRequiredService<IOptions<StorageOptions>>().Value;
    if (string.IsNullOrWhiteSpace(o.AccessKey) || string.IsNullOrWhiteSpace(o.SecretKey))
        throw new InvalidOperationException("Storage credentials are not configured.");

    return new AmazonS3Client(new BasicAWSCredentials(o.AccessKey, o.SecretKey), new AmazonS3Config
    {
        ServiceURL = o.ServiceUrl,
        AuthenticationRegion = o.Region,
        // newer SDK versions add checksums that some S3-compatible stores reject
        RequestChecksumCalculation = RequestChecksumCalculation.WHEN_REQUIRED,
        ResponseChecksumValidation = ResponseChecksumValidation.WHEN_REQUIRED
    });
});

builder.Services.AddTransient<IFilesService, FilesService>();
builder.Services.AddTransient<IFileLabelsService, FileLabelsService>();

builder.Services.AddTransient<ICompaniesService, CompaniesService>();
builder.Services.AddTransient<IProjectsService, ProjectsService>();
builder.Services.AddTransient<IAssignmentsService, AssignmentsService>();
builder.Services.AddTransient<ISprintsService, SprintsService>();
builder.Services.AddTransient<IUsersService, UsersService>();
builder.Services.AddTransient<IProfilePicturesService, ProfilePicturesService>();
builder.Services.AddTransient<IAuthService, AuthService>();
builder.Services.AddTransient<IMessagesService, MessagesService>();
builder.Services.AddTransient<IReportsService, ReportsService>();
builder.Services.AddTransient<INotificationsService, NotificationsService>();
builder.Services.AddSingleton<AssignmentConnections>();
builder.Services.AddTransient<AssignmentBroadcaster>();

builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddProblemDetails();
builder.Services.AddRateLimits();

var app = builder.Build();

// for localhost development
var isDevelopment = app.Environment.IsDevelopment();
// for automated tests
var isTesting = app.Environment.IsEnvironment("Testing");
// for committee, usability testing and QA testing
var isStaging = app.Environment.IsStaging();
// for production deployment
var isProduction = app.Environment.IsProduction();

if (!app.Environment.IsEnvironment("Testing"))
{
    using (var scope = app.Services.CreateScope())
    {
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        db.Database.Migrate();

        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();
        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole<Guid>>>();

        var startAdmin = new User
        {
            UserName = builder.Configuration["AdminCredentials:Username"] 
            ?? throw new InvalidOperationException("Missing initial admin username."),
            Name = builder.Configuration["AdminCredentials:Name"] 
            ?? throw new InvalidOperationException("Missing initial admin name."),
            Email = builder.Configuration["AdminCredentials:Email"] 
            ?? throw new InvalidOperationException("Missing initial admin email."),
            EmailConfirmed = true
        };

        await DatabaseProdSeeder.Seed(
            db, 
            userManager, 
            roleManager, 
            startAdmin, 
            builder.Configuration["AdminCredentials:Password"]
            ?? throw new InvalidOperationException("Missing initial admin password.")
        );

        if (isDevelopment || isStaging)
        {   
            await DatabaseSeeder.Seed(db, userManager, roleManager);
        }
    }
}

// Configure the HTTP request pipeline.
app.Use(async (context, next) =>
{
    // Set on response start so the header also survives the exception handler clearing the response.
    context.Response.OnStarting(() =>
    {
        context.Response.Headers.XContentTypeOptions = "nosniff";
        return Task.CompletedTask;
    });
    await next();
});

if (isDevelopment || isStaging)
{
    if (isDevelopment)
    {
        app.UseDeveloperExceptionPage();
    }
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.UseExceptionHandler();
app.UseStatusCodePages();

if (!app.Environment.IsEnvironment("Testing"))
{
    app.UseHttpsRedirection();
}

app.UseCors("AllowFrontend");

app.UseAuthentication();

// After CORS, so the browser can read a 429, and after authentication, so users are counted separately
if (!isTesting)
{
    app.UseRateLimiter();
}

app.UseAuthorization();

app.MapControllers();
app.MapHub<LiveHub>("/hubs/live");

app.Run();
