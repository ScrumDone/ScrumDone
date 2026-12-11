using EmojiText;
using FluentValidation;
using ScrumDone.Api.DTOs.Messages;

namespace ScrumDone.Api.Validators.AssignmentsData
{
    public sealed class ReactionRemoveDtoValidator : AbstractValidator<ReactionRemoveDto>
    {
        public static bool IsValidEmoji(string input)
        {
            return Emoji.Count(input) == 1 && Emoji.Strip(input).Length == 0;
        }

        public ReactionRemoveDtoValidator()
        {
            RuleFor(x => x.Emoji)
                .NotEmpty()
                .Must(IsValidEmoji)
                .MaximumLength(32)
                .WithMessage("Reaction must be a single emoji.");
        }
    }
}
