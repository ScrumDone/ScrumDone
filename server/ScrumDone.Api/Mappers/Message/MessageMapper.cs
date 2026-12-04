using Riok.Mapperly.Abstractions;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Messages;
using ScrumDone.Api.DTOs.Users;

namespace ScrumDone.Api.Mappers
{
    [Mapper]
    public static partial class MessageMapper
    {
        [MapProperty(nameof(Message.Author),nameof(MessageDto.AuthorProfile), Use = nameof(UserSummary))]
        [MapProperty(nameof(Message.Reactions),nameof(MessageDto.Reactions), Use = nameof(MapReactions))]

        public static partial MessageDto ToDto(this Message message);

        private static UserSummaryDto UserSummary(User user)
        {
            return new UserSummaryDto(user.Id, user.Name);
        }

        private static ReactionsDto MapReactions(IEnumerable<Reaction>? reactions)
        {
            var counts = reactions?
                .GroupBy(r => r.Emoji)
                .Select(g => new ReactionCount
                {
                    Emoji = g.Key,
                    Count = g.Count()
                })
                .ToList() ?? [];

            return new ReactionsDto
            {
                reactionCounts = counts
            };
        }

    }
}
