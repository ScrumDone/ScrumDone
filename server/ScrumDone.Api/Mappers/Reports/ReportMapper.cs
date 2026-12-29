using ScrumDone.Api.DTOs.Reports;
using ScrumDone.Api.DTOs.Assignments;
using ScrumDone.Api.Data;
using Riok.Mapperly.Abstractions;


namespace ScrumDone.Api.Mappers
{
    [Mapper]
    public static partial class ReportMapper
    {
        [MapperIgnoreSource(nameof(Raport.IsDeleted))]
        [MapperIgnoreSource(nameof(Raport.DeletedAt))]
        [MapperIgnoreSource(nameof(Raport.ExpiresAt))]
        [MapperIgnoreSource(nameof(Raport.ProjectId))]
        [MapperIgnoreSource(nameof(Raport.AuthorId))]
        [MapperIgnoreSource(nameof(Raport.Author))]
        [MapProperty(nameof(Raport.Project), nameof(ReportDto.ProjectInfoDto), Use = nameof(GetProjectInfo))]
        public static partial ReportDto ToDto(this Raport report);


        [MapperIgnoreSource(nameof(Raport.ParametersJson))]
        [MapperIgnoreSource(nameof(Raport.DataJson))]
        [MapperIgnoreSource(nameof(Raport.IsDeleted))]
        [MapperIgnoreSource(nameof(Raport.DeletedAt))]
        [MapperIgnoreSource(nameof(Raport.ExpiresAt))]
        [MapperIgnoreSource(nameof(Raport.ProjectId))]
        [MapperIgnoreSource(nameof(Raport.AuthorId))]
        [MapperIgnoreSource(nameof(Raport.Author))]
        [MapProperty(nameof(Raport.Project), nameof(ReportDto.ProjectInfoDto), Use = nameof(GetProjectInfo))]
        public static partial ReportSummaryDto ToSummaryDto(this Raport report);

        private static ProjectInfoDto? GetProjectInfo(Project? project) => project == null ? null : new ProjectInfoDto{Name = project.Name, Id = project.Id};  
    }
}