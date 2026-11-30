using System.Security.Claims;

namespace ScrumDone.Api.Utilities
{
    public static class ClaimsPrincipalExtensions
    {
        // Id zalogowanego użytkownika z ciasteczka sesji (Identity zapisuje je w claimie NameIdentifier).
        // null, gdy żądanie nie jest uwierzytelnione albo claim ma nieoczekiwany format.
        public static Guid? GetUserId(this ClaimsPrincipal principal)
        {
            var value = principal.FindFirstValue(ClaimTypes.NameIdentifier);
            return Guid.TryParse(value, out var userId) ? userId : null;
        }
    }
}
