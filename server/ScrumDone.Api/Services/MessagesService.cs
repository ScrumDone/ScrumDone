using EmojiText;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.VisualBasic;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Messages;
using ScrumDone.Api.Exceptions;
using ScrumDone.Api.Hubs;
using ScrumDone.Api.Mappers;

namespace ScrumDone.Api.Services
{
    public class MessagesService : IMessagesService
    {
        private readonly AppDbContext _context;
        private readonly IFilesService _filesService;
        private readonly INotificationsService _notificationsService;
        private readonly IHubContext<LiveHub> _hub;

        public MessagesService(
            AppDbContext context, IFilesService filesService,
            INotificationsService notificationsService, IHubContext<LiveHub> hub)
        {
            _context = context;
            _filesService = filesService;
            _notificationsService = notificationsService;
            _hub = hub;
        }

        public async Task<MessageDto> UpdateMessageAsync(Guid id, MessageUpdateDto dto, Guid userId)
        {
            var message = await _context.Messages
            .Include(m => m.Author)
            .FirstOrDefaultAsync(m => m.Id == id)
            ?? throw new NotFoundException(nameof(Message), id);

            if (message.AuthorId != userId)
                throw new UnauthorizedAccessException();

            message.Text = dto.Text;
            message.IsEdited = true;

            await _context.SaveChangesAsync();
            await BroadcastAsync(message.AssignmentId, LiveEvents.MessageUpdated,
                new MessageEditedDto(message.Id, message.Text, message.UpdatedAt));

            return message.ToDto(userId);
        }

        public async Task RemoveMessageAsync(Guid id, Guid userId, bool isAdmin)
        {
            var message = await _context.Messages.FirstOrDefaultAsync(m => m.Id == id)
            ?? throw new NotFoundException(nameof(Message), id);

            if (message.AuthorId != userId && !isAdmin)
            {
                throw new UnauthorizedAccessException();
            }

            // Attachments are part of the message, so they go with it
            var files = await _context.Files.Where(f => f.MessageId == id).ToListAsync();
            _context.Files.RemoveRange(files);
            _context.Messages.Remove(message);
            await _context.SaveChangesAsync();
            await BroadcastAsync(message.AssignmentId, LiveEvents.MessageDeleted, message.Id);

            await _filesService.DeleteObjectsAsync(files);
        }

        public async Task<MessageDto> PostReactionAsync(Guid messageId, Guid authorId, ReactionCreateDto dto)
        {
            if (!await _context.Messages.AnyAsync(m => m.Id == messageId))
            {
                throw new NotFoundException(nameof(Message), messageId);
            }

            if (!await _context.Messages.AnyAsync(m => m.Id == messageId && m.Assignment.Project.TeamMembers.Any(tm => tm.UserId == authorId)))
            {
                throw new UnauthorizedAccessException();
            }

            var exists = await _context.Reactions.AnyAsync(r =>
                r.MessageId == messageId && r.AuthorId == authorId && r.Emoji == dto.Emoji);

            if(exists)
            {
                throw new BadRequestException("Reaction already exists.");
            }

            var reaction = new Reaction
            {
                Id = Guid.NewGuid(),
                Emoji = dto.Emoji,
                AuthorId = authorId,
                MessageId = messageId
            };

            await _context.Reactions.AddAsync(reaction);
            await _context.SaveChangesAsync();

            var message = await _context.Messages
                .Include(m => m.Author)
                .Include(m => m.Reactions)
                .FirstOrDefaultAsync(m => m.Id == messageId)
                ?? throw new NotFoundException(nameof(Message), messageId);

            await BroadcastAsync(message.AssignmentId, LiveEvents.ReactionAdded,
                new ReactionEventDto(messageId, dto.Emoji, authorId));
            await NotifyAboutReactionAsync(message, authorId);

            return message.ToDto(authorId);
        }

        private Task BroadcastAsync(Guid assignmentId, string eventName, object data) =>
            _hub.Clients.Group(LiveHub.AssignmentGroup(assignmentId)).SendAsync(eventName, assignmentId, data);

        private async Task NotifyAboutReactionAsync(Message message, Guid userId)
        {
            // the author may have left the project in the meantime
            var assignmentName = await _context.Assignments
                .Where(a => a.Id == message.AssignmentId && a.Project.TeamMembers.Any(tm => tm.UserId == message.AuthorId))
                .Select(a => a.Name)
                .FirstOrDefaultAsync();
            if (assignmentName == null) return;

            await _notificationsService.NotifyAsync(
                NotificationTypeNames.MessageReaction, [message.AuthorId], userId, message.AssignmentId,
                new NotificationItem
                {
                    ResourceType = NotificationResourceType.Message, ResourceId = message.Id,
                    Name = assignmentName, AssignmentId = message.AssignmentId
                });
        }

        public async Task RemoveReactionAsync(Guid Id, Guid userId, ReactionRemoveDto dto)
        {
            var assignmentId = await _context.Messages
                .Where(m => m.Id == Id)
                .Select(m => m.AssignmentId)
                .FirstOrDefaultAsync();

            var reaction = await _context.Reactions
                .FirstOrDefaultAsync(
                m => m.Emoji == dto.Emoji 
                && m.MessageId == Id 
                && m.AuthorId == userId)
                ?? throw new NotFoundException(nameof(Reaction), Id);

            _context.Reactions.Remove(reaction);
            await _context.SaveChangesAsync();
            await BroadcastAsync(assignmentId, LiveEvents.ReactionRemoved, new ReactionEventDto(Id, dto.Emoji, userId));
            return;
        }
    }
}
