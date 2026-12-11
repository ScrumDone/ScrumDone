using Riok.Mapperly.Abstractions;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Messages;
using ScrumDone.Api.DTOs.Users;

namespace ScrumDone.Api.Mappers
{
    [Mapper]
    public static partial class MessageMapper
    {
        public static MessageDto ToDto(this Message message, Guid currentUserId)
        {
            var dto = message.ToDtoCore();

            if (message.IsDeleted)
            {
                dto.Text = string.Empty;
                dto.Reactions = new ReactionsDto { reactionCounts = [] };
                return dto;
            }

            dto.Reactions = new ReactionsDto
            {
                reactionCounts = message.Reactions
                    .GroupBy(r => r.Emoji)
                    .Select(g => new ReactionCount
                    {
                        Emoji = g.Key,
                        Count = g.Count(),
                        ReactedByMe = g.Any(r => r.AuthorId == currentUserId)
                    })
                    .ToList()
            };

            return dto;
        }

        [MapProperty(nameof(Message.Author),nameof(MessageDto.AuthorProfile), Use = nameof(UserSummary))]
        [MapperIgnoreTarget(nameof(MessageDto.Reactions))]   // filled in ToDto above

        public static partial MessageDto ToDtoCore(this Message message);

        private static UserSummaryDto UserSummary(User user)
        {
            return new UserSummaryDto(user.Id, user.Name);
        }

    }
}
