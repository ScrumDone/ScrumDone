using System.Collections.Concurrent;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.Data;

namespace ScrumDone.Api.Hubs
{
    // Which connections have which assignment open. One for the whole app.
    public class AssignmentConnections
    {
        private readonly ConcurrentDictionary<(Guid AssignmentId, string ConnectionId), Guid> _userIds = new();

        public void Add(Guid assignmentId, string connectionId, Guid userId) => _userIds[(assignmentId, connectionId)] = userId;

        public void Remove(Guid assignmentId, string connectionId) => _userIds.TryRemove((assignmentId, connectionId), out _);

        public void RemoveAll(string connectionId)
        {
            foreach (var key in _userIds.Keys.Where(k => k.ConnectionId == connectionId)) _userIds.TryRemove(key, out _);
        }

        public List<(string ConnectionId, Guid UserId)> Get(Guid assignmentId) =>
            _userIds.Where(c => c.Key.AssignmentId == assignmentId).Select(c => (c.Key.ConnectionId, c.Value)).ToList();
    }

    // Sends events of an assignment to those who have it open.
    // Access is checked on every event, because a connection outlives a block, a role change or leaving the project.
    public class AssignmentBroadcaster(
        AppDbContext context, IHubContext<LiveHub> hub, AssignmentConnections connections, ILogger<AssignmentBroadcaster> logger)
    {
        public async Task SendAsync(Guid assignmentId, string eventName, object data)
        {
            try
            {
                var open = connections.Get(assignmentId);
                if (open.Count == 0) return;

                var allowed = await GetAllowedUserIdsAsync(assignmentId, open.Select(c => c.UserId).Distinct().ToList());
                var connectionIds = open.Where(c => allowed.Contains(c.UserId)).Select(c => c.ConnectionId).ToList();
                if (connectionIds.Count == 0) return;

                await hub.Clients.Clients(connectionIds).SendAsync(eventName, assignmentId, data);
            }
            catch (Exception ex)
            {
                // the change is already saved, so its request must not fail
                logger.LogError(ex, "Sending {Event} for assignment {AssignmentId} failed", eventName, assignmentId);
            }
        }

        // same access as GET /assignments/{id}/messages: standard users only in their projects, blocked users nowhere
        public Task<List<Guid>> GetAllowedUserIdsAsync(Guid assignmentId, List<Guid> userIds)
        {
            var now = DateTimeOffset.UtcNow;
            var members = context.Assignments
                .Where(a => a.Id == assignmentId)
                .SelectMany(a => a.Project.TeamMembers.Select(tm => tm.UserId));
            var standardUsers = UsersInRoles(AppRoles.Standard);
            var managers = UsersInRoles(AppRoles.Admin, AppRoles.Manager);

            return context.Users
                .Where(u => userIds.Contains(u.Id)
                            && (u.LockoutEnd == null || u.LockoutEnd <= now)
                            && (standardUsers.Contains(u.Id) ? members.Contains(u.Id) : managers.Contains(u.Id)))
                .Select(u => u.Id)
                .ToListAsync();
        }

        private IQueryable<Guid> UsersInRoles(params string[] roles) =>
            context.UserRoles
                .Where(ur => context.Roles.Any(r => r.Id == ur.RoleId && roles.Contains(r.Name)))
                .Select(ur => ur.UserId);
    }
}
