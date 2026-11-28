using Microsoft.EntityFrameworkCore;
using Microsoft.VisualBasic;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Messages;
using ScrumDone.Api.Exceptions;
using ScrumDone.Api.Mappers;

namespace ScrumDone.Api.Services
{
    public class MessagesService : IMessagesService
    {
        private readonly AppDbContext _context;

        public MessagesService(AppDbContext context)
        {
            _context = context;
        }

        public async Task<PagedResultDto<MessageDto>> GetMessagesForAssignmentAsync(Guid id, MessagesQueryDto query)
        {
            var messagesFromDb = await _context.Messages
                .AsNoTracking()
                .Where(n => n.AssignmentId == id)
                .OrderBy(n => n.CreatedAt)
                .Include(n => n.Author)
                .ToListAsync();

            var childrenLookup = messagesFromDb
                .Where(m => m.ParentMessageId != null)
                .ToLookup(m => m.ParentMessageId!.Value);

            var flatSorted = new List<MessageDto>();
            var rootMessages = messagesFromDb
                .Where(m => m.ParentMessageId == null)
                .Reverse();

            Flatten(rootMessages, childrenLookup, flatSorted);

            var total = flatSorted.Count;
            var messages = flatSorted
                .Skip((query.Page - 1) * query.Limit)
                .Take(query.Limit)
                .ToList();

            var  messagesPaginated = new PagedResultDto<MessageDto>(messages, query.Page, query.Limit, total);
            return messagesPaginated;
        }

        private void Flatten(IEnumerable<Message> messages, ILookup<Guid, Message> lookup, List<MessageDto> flatSorted)
        {
            foreach (var message in messages)
            {
                flatSorted.Add(message.ToDto());

                var responses = lookup[message.Id];
                if (responses.Any())
                {
                    Flatten(responses, lookup, flatSorted);                    
                }
            }
        }

        public async Task<MessageDto> CreateMessageForAssignmentAsync(Guid id, MessageCreateDto dto, Guid authorId)
        {
            var assignmentExist = await _context.Assignment.AnyAsync(a => a.Id == id);
            
            if (!assignmentExist) 
            {
                throw new NotFoundException(nameof(Assignment), id);
            }

            if (dto.ParentMessageId.HasValue)
            {
                var parentMessageExist = await _context.Messages.AnyAsync(m => m.Id == dto.ParentMessageId && m.AssignmentId == id);
                if (!parentMessageExist) 
                {
                    throw new NotFoundException(nameof(Message), dto.ParentMessageId.Value);
                }
            }
            

            var message = new Message
            {
                Id = Guid.NewGuid(),
                AssignmentId = id,
                ParentMessageId = dto.ParentMessageId,
                Text = dto.Text,
                AuthorId = authorId,
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow,
                IsDeleted = false
            };

            _context.Messages.Add(message);
            await _context.SaveChangesAsync();

            return message.ToDto(); 
        }

        public async Task<MessageDto> UpdateMessageAsync(Guid id, MessageUpdateDto dto)
        {
            var message = await _context.Messages
            .Include(m => m.Author)
            .FirstOrDefaultAsync(m => m.Id == id)
            ?? throw new NotFoundException(nameof(Message), id);

            message.Text = dto.Text;
            message.IsEdited = true;

            await _context.SaveChangesAsync();

            return message.ToDto();
        }

        public async Task DeleteMessageAsync(Guid id)
        {
            var message = await _context.Messages.FirstOrDefaultAsync(m => m.Id == id)
            ?? throw new NotFoundException(nameof(Message), id);

            message.Text = "(message removed)"; // that or              .OnDelete(DeleteBehavior.Cascade);

            // _context.Messages.Remove(message);
            await _context.SaveChangesAsync();
            return;
        }
    }
}
