using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.Data;
using ScrumDone.Api.Utilities;

namespace ScrumDone.Api.Hubs
{
    // One connection per client:
    //   - notifications reach the user by id, nothing to subscribe to
    //   - messages and reactions of an assignment reach those who joined it (its view is open). They are not stored for later.
    [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
    public class LiveHub : Hub
    {
        private readonly AppDbContext _context;

        public LiveHub(AppDbContext context)
        {
            _context = context;
        }

        public static string AssignmentGroup(Guid assignmentId) => $"assignment-{assignmentId}";

        // same access as GET /assignments/{id}/messages
        public async Task JoinAssignment(Guid assignmentId)
        {
            var userId = Context.User!.GetUserId();
            var isStandardUser = Context.User!.IsInRole(AppRoles.Standard);

            if (!await _context.Assignments.AnyAsync(a => a.Id == assignmentId
                    && (!isStandardUser || a.Project.TeamMembers.Any(tm => tm.UserId == userId))))
            {
                throw new HubException("Assignment not found or access denied.");
            }

            await Groups.AddToGroupAsync(Context.ConnectionId, AssignmentGroup(assignmentId));
        }

        public Task LeaveAssignment(Guid assignmentId) =>
            Groups.RemoveFromGroupAsync(Context.ConnectionId, AssignmentGroup(assignmentId));
    }

    // names of the events sent to clients
    public static class LiveEvents
    {
        public const string Notification = "notification";          // NotificationDto

        // the first argument is always the assignment id
        public const string MessageCreated = "messageCreated";      // MessageDto
        public const string MessageUpdated = "messageUpdated";      // MessageEditedDto
        public const string MessageDeleted = "messageDeleted";      // message id
        public const string ReactionAdded = "reactionAdded";        // ReactionEventDto
        public const string ReactionRemoved = "reactionRemoved";    // ReactionEventDto
    }
}
