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
        private readonly AssignmentConnections _connections;
        private readonly AssignmentBroadcaster _broadcaster;

        public LiveHub(AppDbContext context, AssignmentConnections connections, AssignmentBroadcaster broadcaster)
        {
            _context = context;
            _connections = connections;
            _broadcaster = broadcaster;
        }

        // the access is checked again on every event, see AssignmentBroadcaster
        public async Task JoinAssignment(Guid assignmentId)
        {
            if (Context.User!.GetUserId() is not Guid userId
                || !await _context.Assignments.AnyAsync(a => a.Id == assignmentId)
                || (await _broadcaster.GetAllowedUserIdsAsync(assignmentId, [userId])).Count == 0)
            {
                throw new HubException("Assignment not found or access denied.");
            }

            _connections.Add(assignmentId, Context.ConnectionId, userId);

            // the connection may have closed during the check, then OnDisconnectedAsync will not clean up after it
            if (Context.ConnectionAborted.IsCancellationRequested) _connections.RemoveAll(Context.ConnectionId);
        }

        public Task LeaveAssignment(Guid assignmentId)
        {
            _connections.Remove(assignmentId, Context.ConnectionId);
            return Task.CompletedTask;
        }

        public override Task OnDisconnectedAsync(Exception? exception)
        {
            _connections.RemoveAll(Context.ConnectionId);
            return base.OnDisconnectedAsync(exception);
        }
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
