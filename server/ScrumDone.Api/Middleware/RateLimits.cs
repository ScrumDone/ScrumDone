using System.Globalization;
using System.Threading.RateLimiting;
using ScrumDone.Api.Utilities;

namespace ScrumDone.Api.Middleware;

// Counters live in memory, separately for each API instance. An endpoint policy applies on top of the general limit.
public static class RateLimits
{
    public const string Login = "login";
    public const string ForgotPassword = "forgot-password";
    public const string AccountLinks = "account-links";
    public const string ReportGeneration = "report-generation";
    public const string Uploads = "uploads";

    public static IServiceCollection AddRateLimits(this IServiceCollection services) =>
        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;   // the body comes from UseStatusCodePages
            options.OnRejected = (context, _) =>
            {
                if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
                    context.HttpContext.Response.Headers.RetryAfter =
                        Math.Ceiling(retryAfter.TotalSeconds).ToString(CultureInfo.InvariantCulture);
                return ValueTask.CompletedTask;
            };

            options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(
                context => Window(UserOrIp(context), 600, TimeSpan.FromMinutes(1)));

            options.AddPolicy(Login, context => Window(Ip(context), 10, TimeSpan.FromMinutes(1)));
            options.AddPolicy(ForgotPassword, context => Window(Ip(context), 5, TimeSpan.FromMinutes(15)));
            options.AddPolicy(AccountLinks, context => Window(Ip(context), 20, TimeSpan.FromMinutes(15)));
            options.AddPolicy(ReportGeneration, context => Window(UserOrIp(context), 30, TimeSpan.FromMinutes(1)));
            options.AddPolicy(Uploads, context => Window(UserOrIp(context), 60, TimeSpan.FromMinutes(1)));
        });

    private static RateLimitPartition<string> Window(string key, int limit, TimeSpan window) =>
        RateLimitPartition.GetFixedWindowLimiter(key, _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = limit,
            Window = window
        });

    private static string UserOrIp(HttpContext context) =>
        context.User.GetUserId() is { } userId ? $"user:{userId}" : Ip(context);

    // Behind a reverse proxy this is the proxy's address, shared by everyone, until forwarded headers are configured
    private static string Ip(HttpContext context) => $"ip:{context.Connection.RemoteIpAddress}";
}
