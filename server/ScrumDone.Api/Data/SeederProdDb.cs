using Bogus;
using ScrumDone.Api.Data;
using AssignmentStatus = ScrumDone.Api.Data.AssignmentStatus;
using Microsoft.AspNetCore.Identity;
using ScrumDone.Api.Controllers.Consts;
public class DatabaseProdSeeder
{
    public static async Task Seed(AppDbContext context, UserManager<User> userManager, RoleManager<IdentityRole<Guid>> roleManager, User startAdmin, string startAdminPassword)
    {
        foreach (var roleName in new[] { $"{AppRoles.Admin}", $"{AppRoles.Manager}", $"{AppRoles.Standard}"})
        {
            if (!await roleManager.RoleExistsAsync(roleName))
            {
                await roleManager.CreateAsync(new IdentityRole<Guid> { Name = roleName });
            }
        }

        foreach (var (name, hexColor) in new[]
        {
            (NotificationTypeNames.AssignmentAssigned, "#0b7880"),
            (NotificationTypeNames.AssignmentUnassigned, "#0b7880"),
            (NotificationTypeNames.AssignmentDeleted, "#0b7880"),
            (NotificationTypeNames.AssignmentDueDateChanged, "#2357b8"),
            (NotificationTypeNames.AssignmentBlocked, "#0b7880"),
            (NotificationTypeNames.AssignmentsDueTomorrow, "#2357b8"),
            (NotificationTypeNames.MessageCreated, "#2045ac"),
            (NotificationTypeNames.MessageReply, "#2045ac"),
            (NotificationTypeNames.MessageReaction, "#2045ac"),
            (NotificationTypeNames.ProjectMemberAdded, "#7c3aed"),
            (NotificationTypeNames.ProjectMemberRemoved, "#7c3aed"),
            (NotificationTypeNames.FileShared, "#b45309")
        })
        {
            if (!context.NotificationTypes.Any(t => t.Name == name))
            {
                context.NotificationTypes.Add(new NotificationType { Id = Guid.NewGuid(), Name = name, HexColor = hexColor });
            }
        }
        await context.SaveChangesAsync();

        if(context.AssignmentStatuses.Any())
        {
            return;
        }

        Randomizer.Seed = new Random(123);
        Random rnd = new Random(123);
        var now = DateTimeOffset.UtcNow;
        
        var statuses = new List<AssignmentStatus>
        {
            new AssignmentStatus { Id = Guid.NewGuid(), Name = "To Do", HexColor = "#D1D5DB", CreatedAt = now, Order = 0 },
            new AssignmentStatus { Id = Guid.NewGuid(), Name = "In Progress", HexColor = "#3B82F6", CreatedAt = now, Order = 1 },
            new AssignmentStatus { Id = Guid.NewGuid(), Name = "In Review", HexColor = "#EAB308", CreatedAt = now, Order = 2 },
            new AssignmentStatus { Id = Guid.NewGuid(), Name = "Done", HexColor = "#22C55E", CreatedAt = now, Order = 3 },
            new AssignmentStatus { Id = Guid.NewGuid(), Name = "Blocked", HexColor = "#EF4444", CreatedAt = now, Order = 4 }
        };
        context.AssignmentStatuses.AddRange(statuses);

        var priorities = new List<AssignmentPriority>
        {
            new AssignmentPriority { Id = Guid.NewGuid(), Name = "Low", HexColor = "#00C950", CreatedAt = now, Order = 0 },
            new AssignmentPriority { Id = Guid.NewGuid(), Name = "Medium", HexColor = "#F0B100", CreatedAt = now, Order = 1 },
            new AssignmentPriority { Id = Guid.NewGuid(), Name = "High", HexColor = "#FB2C36", CreatedAt = now, Order = 2 }
        };
        context.AssignmentPriorities.AddRange(priorities);

        await context.SaveChangesAsync();

        await userManager.CreateAsync(startAdmin, startAdminPassword);
        await userManager.AddToRoleAsync(startAdmin, $"{AppRoles.Admin}");

        context.SaveChanges();
    }
}
