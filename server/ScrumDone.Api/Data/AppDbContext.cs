using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using ScrumDone.Api.Data.Common;
using System.Linq.Expressions;

namespace ScrumDone.Api.Data
{
    public class AppDbContext : IdentityDbContext<User, IdentityRole<Guid>, Guid>
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
        {

        }

        public DbSet<User> Users { get; set; }
        public DbSet<UserInvitation> Invitations { get; set; }
        public DbSet<Company> Companies { get; set; }
        public DbSet<CooperationLog> CooperationLogs { get; set; }
        public DbSet<Project> Projects { get; set; }
        public DbSet<Assignment> Assignments { get; set; }
        public DbSet<Report> Reports { get; set; }
        public DbSet<ContactPerson> ContactPeople { get; set; }
        public DbSet<CompanyNote> CompanyNotes { get; set; }
        public DbSet<Message> Messages { get; set; }
        public DbSet<Notification> Notifications { get; set; }
        public DbSet<File> Files { get; set; }
        public DbSet<FileLabel> FileLabels { get; set; }
        public DbSet<AssignmentStatus> AssignmentStatuses { get; set; }
        public DbSet<AssignmentPriority> AssignmentPriorities { get; set; }
        public DbSet<AssignmentLabel> AssignmentLabels { get; set; }
        public DbSet<Sprint> Sprints { get; set; }
        public DbSet<Reaction> Reactions { get; set; }
        public DbSet<NotificationType> NotificationTypes { get; set; }
        public DbSet<ProjectUserMTMRelation> ProjectUserMTMTable { get; set; }
        public DbSet<AssignmentUserMTMRelation> AssignmentUserMTMTable { get; set; }
        public DbSet<AssignmentAssignmentLabelMTMRelation> AssignmentAssignmentLabelMTMTable { get; set; }
        public DbSet<FileFileLabelMTMRelation> FileFileLabelMTMTable { get; set; }
        public DbSet<FileAccessMTMRelation> FileAccessMTMTable { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            modelBuilder.Entity<Message>()
             .HasOne(m => m.ParentMessage)
             .WithMany(m => m.Responses)
             .HasForeignKey(m => m.ParentMessageId)
             .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<Notification>()
                .HasOne(n => n.Author)
                .WithMany(u => u.AuthoredNotifications)
                .HasForeignKey(n => n.AuthorId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<Notification>()
                .HasIndex(n => new { n.NotifiedId, n.IsRead });

            modelBuilder.Entity<Notification>()
                .OwnsMany(n => n.Items, items =>
                {
                    items.ToJson();
                    items.Property(i => i.ResourceType).HasConversion<string>();
                });

            modelBuilder.Entity<Notification>()
                .HasOne(n => n.Notified)
                .WithMany(u => u.ReceivedNotifications)
                .HasForeignKey(n => n.NotifiedId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<File>()
                .HasOne(f => f.Author)
                .WithMany(u => u.AuthoredFiles)
                .HasForeignKey(f => f.AuthorId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<User>(e =>
            {
                e.HasIndex(u => u.NormalizedUserName).HasDatabaseName("UserNameIndex")
                 .IsUnique().HasFilter("\"IsDeleted\" = false");
                e.HasIndex(u => u.NormalizedEmail).HasDatabaseName("EmailIndex")
                 .IsUnique().HasFilter("\"IsDeleted\" = false");
            });

            modelBuilder.Entity<Assignment>(entity =>
                {
                    entity.HasIndex(x => x.SprintId);
                    entity.HasIndex(x => x.DueDate);
                    entity.HasIndex(x => x.ParentAssignmentId);

                    entity.HasOne(t => t.ParentAssignment)
                        .WithMany(u => u.SubAssignments)
                        .HasForeignKey(t => t.ParentAssignmentId)
                        .OnDelete(DeleteBehavior.Restrict);
                });

            modelBuilder.Entity<AssignmentUserMTMRelation>(entity =>
            {
                entity.HasIndex(x => new { x.AssignmentId, x.UserId })
                    .IsUnique()
                    .HasFilter("\"IsDeleted\" = false");
            });

            modelBuilder.Entity<AssignmentAssignmentLabelMTMRelation>(entity =>
            {
                entity.HasIndex(x => new { x.AssignmentId, x.AssignmentLabelId })
                    .IsUnique()
                    .HasFilter("\"IsDeleted\" = false");
            });

            modelBuilder.Entity<FileFileLabelMTMRelation>(entity =>
            {
                entity.HasIndex(x => new { x.FileId, x.FileLabelId })
                    .IsUnique()
                    .HasFilter("\"IsDeleted\" = false");
            });

            modelBuilder.Entity<FileAccessMTMRelation>(entity =>
            {
                entity.HasIndex(x => new { x.FileId, x.UserId })
                    .IsUnique()
                    .HasFilter("\"IsDeleted\" = false");
            });

            // Automaticaly disable soft deleted data from queries unless overriden
            foreach (var entityType in modelBuilder.Model.GetEntityTypes())
            {
                if (typeof(IHasSoftDelete).IsAssignableFrom(entityType.ClrType))
                {
                    var param = Expression.Parameter(entityType.ClrType, "e");
                    var body = Expression.Equal(
                        Expression.Property(param, nameof(IHasSoftDelete.IsDeleted)),
                        Expression.Constant(false)
                    );
                    var lambda = Expression.Lambda(body, param);

                    modelBuilder.Entity(entityType.ClrType).HasQueryFilter(lambda);
                }
            }

            modelBuilder.Entity<Report>(entity =>
            {
                entity.HasOne(r => r.Author)
                    .WithMany(u => u.CreatedReports) // upewnij się, że używasz kolekcji raportów z encji User
                    .HasForeignKey(r => r.AuthorId)
                    .IsRequired(false)
                    .OnDelete(DeleteBehavior.Restrict);

                entity.Property(r => r.Type)
                    .HasConversion<string>()
                    .HasMaxLength(50);

                entity.Property(r => r.ParametersJson).HasColumnType("jsonb");
                
                entity.Property(r => r.DataJson).HasColumnType("jsonb");

                entity.HasIndex(r => new { r.IsSaved, r.ExpiresAt });
            });
        }

        public override async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
        {
            var now = DateTimeOffset.UtcNow;

            foreach (var entry in ChangeTracker.Entries())
            {
                // Handle CreatedAt
                if (entry.State == EntityState.Added)
                {
                    if (entry.Entity is IHasCreatedAt createdAtEntity)
                    {
                        createdAtEntity.CreatedAt = now;
                    }

                    if (entry.Entity is IHasUpdatedAt updatedAtEntity)
                    {
                        updatedAtEntity.UpdatedAt = now;
                    }

                    if (entry.Entity is IHasSoftDelete softDeleteEntity)
                    {
                        softDeleteEntity.IsDeleted = false;
                        softDeleteEntity.DeletedAt = null;
                    }
                }

                // Handle UpdatedAt
                if (entry.State == EntityState.Modified)
                {
                    if (entry.Entity is IHasUpdatedAt updatedAtEntity)
                    {
                        updatedAtEntity.UpdatedAt = now;
                    }
                }

                // Handle SoftDelete
                if (entry.State == EntityState.Modified)
                {
                    if (entry.Entity is IHasSoftDelete softDeleteEntity)
                    {
                        var originalIsDeleted = (bool)entry.Property(nameof(IHasSoftDelete.IsDeleted)).OriginalValue;
                        var currentIsDeleted = (bool)entry.Property(nameof(IHasSoftDelete.IsDeleted)).CurrentValue;

                        // Trying to modify already deleted entity WITHOUT restoring -> block
                        if (originalIsDeleted && currentIsDeleted)
                        {
                            throw new InvalidOperationException("Cannot modify a soft-deleted entity.");
                        }

                        // Restoring (true -> false)
                        if (originalIsDeleted && !currentIsDeleted)
                        {
                            softDeleteEntity.DeletedAt = null;
                        }

                        // Deleting (false -> true)
                        if (!originalIsDeleted && currentIsDeleted)
                        {
                            softDeleteEntity.DeletedAt = now;
                        }
                    }
                }

                // Handle Hard Delete -> Soft Delete
                if (entry.State == EntityState.Deleted)
                {
                    if (entry.Entity is IHasSoftDelete softDeleteEntity)
                    {
                        if (!softDeleteEntity.IsDeleted)
                        {
                            entry.State = EntityState.Modified;
                            softDeleteEntity.IsDeleted = true;
                            softDeleteEntity.DeletedAt = now;
                        }
                    }
                }
            }

            return await base.SaveChangesAsync(cancellationToken);
        }
    }
}
