using ScrumDone.Api.DTOs.Reports;
using ScrumDone.Api.DTOs.Assignments;
using ScrumDone.Api.DTOs.Users;
using ScrumDone.Api.Data;
using Riok.Mapperly.Abstractions;


namespace ScrumDone.Api.Mappers
{
    [Mapper]
    public static partial class ReportMapper
    {
        [MapperIgnoreSource(nameof(Report.IsDeleted))]
        [MapperIgnoreSource(nameof(Report.DeletedAt))]
        [MapperIgnoreSource(nameof(Report.ExpiresAt))]
        [MapperIgnoreSource(nameof(Report.ProjectId))]
        [MapperIgnoreSource(nameof(Report.AuthorId))]
        [MapProperty(nameof(Report.Author), nameof(ReportDto.Author), Use = nameof(GetAuthor))]
        [MapProperty(nameof(Report.Project), nameof(ReportDto.ProjectInfoDto), Use = nameof(GetProjectInfo))]
        public static partial ReportDto ToDto(this Report report);


        [MapperIgnoreSource(nameof(Report.ParametersJson))]
        [MapperIgnoreSource(nameof(Report.DataJson))]
        [MapperIgnoreSource(nameof(Report.IsDeleted))]
        [MapperIgnoreSource(nameof(Report.DeletedAt))]
        [MapperIgnoreSource(nameof(Report.ExpiresAt))]
        [MapperIgnoreSource(nameof(Report.ProjectId))]
        [MapperIgnoreSource(nameof(Report.AuthorId))]
        [MapProperty(nameof(Report.Author), nameof(ReportDto.Author), Use = nameof(GetAuthor))]
        [MapProperty(nameof(Report.Project), nameof(ReportDto.ProjectInfoDto), Use = nameof(GetProjectInfo))]
        public static partial ReportSummaryDto ToSummaryDto(this Report report);

        private static UserSummaryDto? GetAuthor(User? author) => author?.ToSummaryDto();

        private static ProjectInfoDto? GetProjectInfo(Project? project) => project == null ? null : new ProjectInfoDto{Name = project.Name, Id = project.Id};  
    }
}