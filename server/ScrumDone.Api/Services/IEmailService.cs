using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace ScrumDone.Api.Services
{
    public interface IEmailService
    {
        Task SendAsync(
            string to, 
            string subject, 
            string html, 
            string text, 
            CancellationToken ct = default);
    }
}