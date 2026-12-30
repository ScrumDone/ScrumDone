using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Companies;
using ScrumDone.Api.Services;
using ScrumDone.Api.Utilities;
using System.ComponentModel.DataAnnotations;
using System.Reflection.Metadata.Ecma335;
using static Microsoft.EntityFrameworkCore.DbLoggerCategory;
using static Microsoft.EntityFrameworkCore.DbLoggerCategory.Model;

namespace ScrumDone.Api.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class CompaniesController : ControllerBase
    {
        // project linking in /projects/{id:guid} and filtering for companies in /projects
        // for now we assume all users have access
        // order by may be added and automated later, but for now we just order by created date desc
        // search (filtering) to be implemented later too

        private readonly ICompaniesService _companiesService;

        public CompaniesController(ICompaniesService companiesService) 
        {
            _companiesService = companiesService;
        }

        // /companies
        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpGet]
        [ProducesResponseType(typeof(PagedResultDto<CompanyListItemDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetCompanies(
            [FromQuery] CompanyQueryDto query, 
            [FromServices] IValidator<CompanyQueryDto> validator)
        {
            await validator.ValidateAndThrowAsync(query);
            return Ok(await _companiesService.GetCompaniesAsync(query));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpGet("{id:guid}")]
        [ProducesResponseType(typeof(CompanyDetailDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetCompanyById([FromRoute] Guid id)
        {
            return Ok(await _companiesService.GetCompanyByIdAsync(id));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpPost]
        [ProducesResponseType(typeof(CompanyDetailDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> CreateCompany(
            [FromBody] CompanyCreateDto dto, 
            [FromServices] IValidator<CompanyCreateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);
            var result = await _companiesService.CreateCompanyAsync(dto);
            return CreatedAtAction(nameof(GetCompanyById), new { id = result.Id }, result);
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpPatch("{id:guid}")]
        [ProducesResponseType(typeof(CompanyDetailDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UpdateCompany(
            [FromRoute] Guid id, 
            [FromBody] CompanyUpdateDto dto, 
            [FromServices] IValidator<CompanyUpdateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);
            return Ok(await _companiesService.UpdateCompanyAsync(id, dto));
        }

        [Authorize(Roles = $"{AppRoles.Admin}")]
        [HttpDelete("{id:guid}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> DeleteCompany([FromRoute] Guid id)
        {
            await _companiesService.DeleteCompanyAsync(id);
            return NoContent();
        }

        // /companies/{id:guid}/notes
        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpGet("{id:guid}/notes")]
        [ProducesResponseType(typeof(PagedResultDto<CompanyNoteDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetCompanyNotes(
            [FromRoute] Guid id, 
            [FromQuery] CompanyNoteQueryDto query,
            [FromServices] IValidator<CompanyNoteQueryDto> validator)
        {
            await validator.ValidateAndThrowAsync(query);
            return Ok(await _companiesService.GetCompanyNotesAsync(id, query));
        }
        
        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpPost("{id:guid}/notes")]
        [ProducesResponseType(typeof(CompanyNoteDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> CreateCompanyNote(
            [FromRoute] Guid id, 
            [FromBody] CompanyNoteCreateDto dto,
            [FromServices] IValidator<CompanyNoteCreateDto> validator)
        {
            if (User.GetUserId() is not Guid authorId)
            {
                return Unauthorized();
            }

            await validator.ValidateAndThrowAsync(dto);
            return Ok(await _companiesService.CreateCompanyNoteAsync(id, dto, authorId));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpPatch("{id:guid}/notes/{noteId:guid}")]
        [ProducesResponseType(typeof(CompanyNoteDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UpdateCompanyNote(
            [FromRoute] Guid id, 
            [FromRoute] Guid noteId, 
            [FromBody] CompanyNoteUpdateDto dto,
            [FromServices] IValidator<CompanyNoteUpdateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);
            return Ok(await _companiesService.UpdateCompanyNoteAsync(id, noteId, dto));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpDelete("{id:guid}/notes/{noteId:guid}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> DeleteCompanyNote(
            [FromRoute] Guid id, 
            [FromRoute] Guid noteId)
        {
            await _companiesService.DeleteCompanyNoteAsync(id, noteId);
            return NoContent();
        }

        // /companies/{id:guid}/contacts
        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpGet("{id:guid}/contacts")]
        [ProducesResponseType(typeof(PagedResultDto<ContactPersonDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetCompanyContacts(
            [FromRoute] Guid id,
            [FromQuery] ContactPersonQueryDto query,
            [FromServices] IValidator<ContactPersonQueryDto> validator)
        {
            await validator.ValidateAndThrowAsync(query);
            return Ok(await _companiesService.GetCompanyContactsAsync(id, query));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpPost("{id:guid}/contacts")]
        [ProducesResponseType(typeof(ContactPersonDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> CreateCompanyContact(
            [FromRoute] Guid id,
            [FromBody] ContactPersonCreateDto dto,
            [FromServices] IValidator<ContactPersonCreateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);
            return Ok(await _companiesService.CreateCompanyContactAsync(id, dto));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpPatch("{id:guid}/contacts/{contactId:guid}")]
        [ProducesResponseType(typeof(ContactPersonDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UpdateCompanyContact(
            [FromRoute] Guid id,
            [FromRoute] Guid contactId,
            [FromBody] ContactPersonUpdateDto dto,
            [FromServices] IValidator<ContactPersonUpdateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);
            return Ok(await _companiesService.UpdateCompanyContactAsync(id, contactId, dto));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpDelete("{id:guid}/contacts/{contactId:guid}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> DeleteCompanyContact(
            [FromRoute] Guid id,
            [FromRoute] Guid contactId)
        {
            await _companiesService.DeleteCompanyContactAsync(id, contactId);
            return NoContent();
        }


        // /companies/{id:guid}/logs

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpGet("{id:guid}/logs")]
        [ProducesResponseType(typeof(PagedResultDto<CooperationLogDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetCompanyLogs(
            [FromRoute] Guid id,
            [FromQuery] CooperationLogQueryDto query,
            [FromServices] IValidator<CooperationLogQueryDto> validator)
        {
            await validator.ValidateAndThrowAsync(query);
            return Ok(await _companiesService.GetCompanyLogsAsync(id, query));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpPost("{id:guid}/logs")]
        [ProducesResponseType(typeof(CooperationLogDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> CreateCompanyLog(
            [FromRoute] Guid id,
            [FromBody] CooperationLogCreateDto dto,
            [FromServices] IValidator<CooperationLogCreateDto> validator)
        {
            if (User.GetUserId() is not Guid authorId)
            {
                return Unauthorized();
            }

            await validator.ValidateAndThrowAsync(dto);
            var result = await _companiesService.CreateCompanyLogAsync(id, dto, authorId);
            return CreatedAtAction(nameof(GetCompanyLogs), new { id = result.Id }, result);
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpPatch("{id:guid}/logs/{logId:guid}")]
        [ProducesResponseType(typeof(CooperationLogDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UpdateCompanyLog(
            [FromRoute] Guid id, 
            [FromRoute] Guid logId, 
            [FromBody] CooperationLogUpdateDto dto,
            [FromServices] IValidator<CooperationLogUpdateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);
            return Ok(await _companiesService.UpdateCompanyLogAsync(id, logId, dto));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpDelete("{id:guid}/logs/{logId:guid}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        public async Task<IActionResult> DeleteCompanyLog(
            [FromRoute] Guid id,
            [FromRoute] Guid logId)
        {
            await _companiesService.DeleteCompanyLogAsync(id, logId);
            return NoContent();
        }
    }
}
