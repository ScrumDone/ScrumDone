using FluentValidation;
using ScrumDone.Api.DTOs.Messages;

namespace ScrumDone.Api.Validators.Messages
{
    public sealed class MessageCreateFormDtoValidator : AbstractValidator<MessageCreateFormDto>
    {
        public const int MaxFiles = 10;

        public MessageCreateFormDtoValidator()
        {
            RuleFor(x => x.Text)
                .NotEmpty()
                .MaximumLength(1000);

            RuleFor(x => x.Files)
                .Must(files => files.Count <= MaxFiles)
                .WithMessage($"A message can include at most {MaxFiles} files.");
        }
    }
}
