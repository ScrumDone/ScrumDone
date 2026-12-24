using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace ScrumDone.Api.Services
{
    using System.ComponentModel.DataAnnotations;
    using System.Net;
    using MailKit;
    using MailKit.Net.Smtp;
    using MailKit.Security;
    using Microsoft.Extensions.Options;
    using MimeKit;

    // loosely based on https://mailtrap.io/blog/asp-net-core-send-email/

    public class EmailSettings
    {
        [Required] public string Host { get; set; } = default!;
        public int Port { get; set; } = 465;
        public bool UseSsl { get; set; } = true;
        [Required] public string Username { get; set; } = default!;
        [Required] public string Password { get; set; } = default!;
        [Required] public string FromAddress { get; set; } = default!;
        [Required] public string FromName { get; set; } = default!;
    }
    public record EmailContent(string Subject, string Html, string Text);
    public class EmailService : IEmailService
    {
        private const string LogoCid = "logo@scrumdone";
        private const string Brand = "#1ba9f5";

        private static readonly string LogoPath =
            Path.Combine(AppContext.BaseDirectory, "Utilities", "logo_small.png");
        
        private readonly EmailSettings _settings;

        public EmailService(IOptions<EmailSettings> options) => _settings = options.Value;

        public async Task SendAsync(string to, string subject, string html, string text, CancellationToken ct = default)
        {
            var message = new MimeMessage();
            message.From.Add(new MailboxAddress(_settings.FromName, _settings.FromAddress));
            message.To.Add(MailboxAddress.Parse(to));
            message.Subject = subject;
            //Split html and body for better mail provider coverage
            message.Body = new BodyBuilder { HtmlBody = html, TextBody = text }.ToMessageBody();

            var security = _settings.UseSsl
                    ? SecureSocketOptions.SslOnConnect   // port 465
                    : SecureSocketOptions.StartTls;      // port 587

            // Wait only up to 15 secs for provider
            using var client = new SmtpClient { Timeout = 15000 };
            await client.ConnectAsync(_settings.Host, _settings.Port, security, ct);
            await client.AuthenticateAsync(_settings.Username, _settings.Password, ct);
            await client.SendAsync(message, ct);
            await client.DisconnectAsync(true, ct);

            return;
        }

        public static EmailContent Invitation(string link, DateTimeOffset expiresAt) => Render(
            subject: "Zaproszenie do ScrumDone",
            title: "Zaproszenie do ScrumDone",
            intro: "Administrator zaprasza Cię do dołączenia do ScrumDone. " +
                   "Kliknij przycisk poniżej, aby ustawić hasło i aktywować konto. " +
                   $"Zaproszenie wygasa {expiresAt.UtcDateTime:dd.MM.yyyy} (UTC).",
            buttonText: "Przyjmij zaproszenie",
            link: link,
            footer: "Ta wiadomość została wysłana, ponieważ ktoś zaprosił ten adres e-mail do ScrumDone. " +
                    "Jeśli zaproszenie jest dla Ciebie niespodzianką, zignoruj tę wiadomość.");

        // "2 godziny" must match DataProtectionTokenProviderOptions.TokenLifespan in Program.cs
        public static EmailContent PasswordReset(string link) => Render(
            subject: "Resetowanie hasła w ScrumDone",
            title: "Zresetuj hasło",
            intro: "Otrzymaliśmy prośbę o zresetowanie hasła do Twojego konta w ScrumDone. " +
                   "Kliknij przycisk poniżej, aby ustawić nowe hasło. Link wygaśnie za 2 godziny.",
            buttonText: "Zresetuj hasło",
            link: link,
            footer: "Jeśli nie chcesz zmieniać hasła, zignoruj tę wiadomość. " +
                    "Twoje hasło pozostanie bez zmian.");

        private static EmailContent Render(
            string subject, string title, string intro, string buttonText, string link, string footer)
        {
            const string fallback = "Jeśli przycisk nie działa, skopiuj ten link do przeglądarki:";

            var href = WebUtility.HtmlEncode(link);
            var safeTitle = WebUtility.HtmlEncode(title);
            var safeIntro = WebUtility.HtmlEncode(intro);
            var safeButton = WebUtility.HtmlEncode(buttonText);
            var safeFooter = WebUtility.HtmlEncode(footer);

            var html = $"""
                <!DOCTYPE html>
                <html lang="pl">
                <head>
                  <meta charset="utf-8">
                  <meta name="viewport" content="width=device-width, initial-scale=1">
                  <title>{safeTitle}</title>
                </head>
                <body style="margin:0;padding:24px;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#222222;">
                  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:8px;padding:32px;">
                    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
                      <tr>
                        <td style="padding-right:12px;">
                          <img src="cid:{LogoCid}" alt="ScrumDone" width="40" height="40"
                               style="display:block;border-radius:50%;">
                        </td>
                        <td style="font-size:20px;font-weight:bold;color:{Brand};">ScrumDone</td>
                      </tr>
                    </table>
                    <h1 style="margin:0 0 16px;font-size:22px;color:#111827;">{safeTitle}</h1>
                    <p style="font-size:15px;line-height:1.6;">{safeIntro}</p>
                    <p style="margin:24px 0;">
                      <a href="{href}"
                         style="display:inline-block;background:{Brand};color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:6px;font-weight:bold;">
                        {safeButton}
                      </a>
                    </p>
                    <p style="font-size:13px;color:#6b7280;">
                      {fallback}<br>
                      <a href="{href}" style="color:{Brand};word-break:break-all;">{href}</a>
                    </p>
                    <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;">
                    <p style="font-size:12px;color:#6b7280;line-height:1.5;">{safeFooter}</p>
                  </div>
                </body>
                </html>
                """;


            var text = $"""
                {title}

                {intro}

                {link}

                {footer}
                """;

            return new EmailContent(subject, html, text);
        }
    }
}