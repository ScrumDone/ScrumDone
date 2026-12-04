using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace ScrumDone.Api.Services
{
    using System.ComponentModel.DataAnnotations;
    using MailKit;
    using MailKit.Net.Smtp;
    using MailKit.Security;
    using Microsoft.Extensions.Options;
    using MimeKit;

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

    public class EmailService : IEmailService
    {
        private readonly EmailSettings _settings;

        public EmailService(IOptions<EmailSettings> options) => _settings = options.Value;
        
        public async Task SendAsync(string to, string subject, string html, string text, CancellationToken ct = default)
        {
            var message = new MimeMessage();
            message.From.Add(new MailboxAddress(_settings.FromName, _settings.Username));
            message.To.Add(MailboxAddress.Parse(to));
            message.Subject = subject;
            message.Body = new BodyBuilder { HtmlBody = html, TextBody = text }.ToMessageBody();

            using var client = new SmtpClient { Timeout = 15000 };
            await client.ConnectAsync(_settings.Host, _settings.Port, SecureSocketOptions.SslOnConnect, ct);
            await client.AuthenticateAsync(_settings.Username, _settings.Password, ct);
            await client.SendAsync(message, ct);
            await client.DisconnectAsync(true, ct);

            return;
        }
    }
}