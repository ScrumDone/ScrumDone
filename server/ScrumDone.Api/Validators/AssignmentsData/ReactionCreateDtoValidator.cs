using System.Collections.Frozen;
using FluentValidation;
using ScrumDone.Api.DTOs.Messages;
using EmojiText;

namespace ScrumDone.Api.Validators.AssignmentData
{
    public sealed class ReactionCreateDtoValidator : AbstractValidator<ReactionCreateDto>
    {
        public static bool IsValidEmoji(string input)
        {
            return Emoji.Count(input) == 1 && Emoji.Strip(input).Length == 0;
        }

        public ReactionCreateDtoValidator()
        {
            RuleFor(x => x.Emoji)
                .NotEmpty()
                .Must(IsValidEmoji)
                .MaximumLength(32)
                .WithMessage("Reaction must be a single emoji.");
        }
    }
}
