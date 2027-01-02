using FluentValidation;
using ScrumDone.Api.DTOs.Notifications;

namespace ScrumDone.Api.Validators.Notifications
{
    public sealed class NotificationQueryDtoValidator : AbstractValidator<NotificationQueryDto>
    {
        public NotificationQueryDtoValidator()
        {
            RuleFor(x => x.Page)
                .GreaterThanOrEqualTo(1);

            RuleFor(x => x.Limit)
                .InclusiveBetween(1, 100);
        }
    }
}
