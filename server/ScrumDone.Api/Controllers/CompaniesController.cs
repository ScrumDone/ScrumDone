using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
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
        // project linking in /projects/{id} and filtering for companies in /projects
        // for now we assume all users have access
        // order by may be added and automated later, but for now we just order by created date desc
        // search (filtering) to be implemented later too

        private readonly ICompaniesService _companiesService;

        public CompaniesController(ICompaniesService companiesService) 
        {
            _companiesService = companiesService;
        }

        // /companies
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

        [HttpGet("{id}")]
        [ProducesResponseType(typeof(CompanyDetailDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetCompanyById([FromRoute] Guid id)
        {
            return Ok(await _companiesService.GetCompanyByIdAsync(id));
        }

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

        [HttpPatch("{id}")]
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

        [HttpDelete("{id}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> DeleteCompany([FromRoute] Guid id)
        {
            await _companiesService.DeleteCompanyAsync(id);
            return NoContent();
        }

        // /companies/{id}/notes

        [HttpGet("{id}/notes")]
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
        

        // Autorem notatki jest zalogowany użytkownik, więc bez sesji nie da się jej utworzyć
        [HttpPost("{id}/notes")]
        [Authorize]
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

        [HttpPatch("{id}/notes/{noteId}")]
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

        [HttpDelete("{id}/notes/{noteId}")]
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

        // /companies/{id}/contacts

        [HttpGet("{id}/contacts")]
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

        [HttpPost("{id}/contacts")]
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

        [HttpPatch("{id}/contacts/{contactId}")]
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

        [HttpDelete("{id}/contacts/{contactId}")]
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


        // /companies/{id}/logs

        [HttpGet("{id}/logs")]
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

        // Autorem wpisu historii współpracy jest zalogowany użytkownik
        [HttpPost("{id}/logs")]
        [Authorize]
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

        [HttpPatch("{id}/logs/{logId}")]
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

        [HttpDelete("{id}/logs/{logId}")]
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
