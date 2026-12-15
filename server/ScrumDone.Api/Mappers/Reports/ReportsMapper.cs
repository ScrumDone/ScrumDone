using Microsoft.AspNetCore.WebUtilities;
using Riok.Mapperly.Abstractions;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Companies;
using ScrumDone.Api.DTOs.Projects;
using ScrumDone.Api.DTOs.Reports;
using ScrumDone.Api.DTOs.Sprints;
using ScrumDone.Api.DTOs.Users;

namespace ScrumDone.Api.Mappers
{
    [Mapper]
    public static partial class ReportMapper
    {
        private static int capacityHours = 40;

    }
}
