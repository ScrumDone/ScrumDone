using Amazon.S3;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using Npgsql;
using ScrumDone.Api.Data;

namespace ScrumDone.Api.Tests.Common;

// InMemory by default; pass PostgresFixture.ConnectionString to run on a real Postgres
internal sealed class ScrumDoneApiFactory(string? postgresConnectionString = null) : WebApplicationFactory<Program>
{
    private readonly string _databaseName = $"ScrumDoneTests-{Guid.NewGuid()}";

    public FakeS3Client Storage => (FakeS3Client)Services.GetRequiredService<IAmazonS3>();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");

        builder.ConfigureAppConfiguration((context, config) =>
        {
            config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Frontend:BaseUrl"] = "http://localhost:3000",
                ["Storage:BucketName"] = "test-bucket",
                ["Storage:AccessKey"] = "test",
                ["Storage:SecretKey"] = "test",
                ["Storage:ServiceUrl"] = "http://localhost",
                ["Storage:Region"] = "us-east-1"
            });
        });

        builder.ConfigureServices(services =>
        {
            services.RemoveAll<DbContextOptions<AppDbContext>>();
            services.RemoveAll<IDbContextOptionsConfiguration<AppDbContext>>();

            services.AddDbContext<AppDbContext>(options =>
            {
                if (postgresConnectionString is null)
                {
                    options.UseInMemoryDatabase(_databaseName)
                           .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning));
                }
                else
                {
                    // no pooling, so that the databases of finished tests don't keep connections open
                    options.UseNpgsql(new NpgsqlConnectionStringBuilder(postgresConnectionString)
                    {
                        Database = _databaseName,
                        Pooling = false
                    }.ConnectionString);
                }
            });

            services.RemoveAll<IAmazonS3>();
            services.AddSingleton<IAmazonS3, FakeS3Client>();
        });

        builder.ConfigureLogging(logging =>
        {
            logging.ClearProviders();
            logging.SetMinimumLevel(LogLevel.Warning);
        });
    }

    public async Task SeedDatabaseAsync(Func<AppDbContext, Task> seed)
    {
        using var scope = Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        // No EnsureDeleted: the database name is unique per factory instance
        await db.Database.EnsureCreatedAsync();

        await seed(db);
        await db.SaveChangesAsync();
    }
}