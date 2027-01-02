using ScrumDone.Api.Services;

public class DeadlineReminderService(IServiceScopeFactory scopeFactory, ILogger<DeadlineReminderService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromHours(1));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                using var scope = scopeFactory.CreateScope();
                var notifications = scope.ServiceProvider.GetRequiredService<INotificationsService>();
                await notifications.SendDeadlineRemindersAsync(DateTimeOffset.UtcNow);
            }
            catch (Exception ex)
            {
                // an unhandled exception here would stop the whole API; the next tick tries again
                logger.LogError(ex, "Sending deadline reminders failed");
            }
        }
    }
}
