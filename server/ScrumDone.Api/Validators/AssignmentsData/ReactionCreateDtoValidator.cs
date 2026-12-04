using System.Collections.Frozen;
using FluentValidation;
using ScrumDone.Api.DTOs.Messages;

namespace ScrumDone.Api.Validators.Reactions
{
    public sealed class ReactionCreateDtoValidator : AbstractValidator<ReactionCreateDto>
    {
        private static readonly System.Collections.Frozen.FrozenSet<string> AllowedEmojis = new[]
        {
            "👍", "❤️", "😂", "😮", "😢", "🔥"
        }.ToFrozenSet();

        public static bool IsValidEmoji(string input) => AllowedEmojis.Contains(input);

        public ReactionCreateDtoValidator()
        {
            RuleFor(x => x.Emoji)
                .NotEmpty()
                .Must(IsValidEmoji)
                .MaximumLength(1000);
        }
    }
}
