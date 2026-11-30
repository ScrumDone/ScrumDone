using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Mvc;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Companies;
using ScrumDone.Api.Exceptions;
using ScrumDone.Api.Mappers;
using System.Text.Json;
using Microsoft.AspNetCore.Components.Web;
using System.ComponentModel;

namespace ScrumDone.Api.Services
{
    public class CompaniesService : ICompaniesService
    {
        private readonly AppDbContext _context;

        public CompaniesService(AppDbContext context)
        {
            _context = context;
        }

        //companies
        public async Task<PagedResultDto<CompanyListItemDto>> GetCompaniesAsync(CompanyQueryDto query)
        {
            var total = await _context.Companies.CountAsync();
            var companies = await _context.Companies
                .OrderByDescending(c => c.Name)
                .ThenBy(c => c.Id)
                .Skip((query.Page - 1) * (query.Limit))
                .Take(query.Limit)
                .Select(c => new CompanyListItemDto(
                    c.Id,
                    c.Name,
                    c.Nip,
                    c.CreatedAt,
                    c.UpdatedAt,
                    c.ContactPeople
                        .Where(cp => cp.IsPrimary)
                        .Select(cp => new ContactPersonDto(cp.Id, cp.Name, cp.Role, cp.Email, cp.Phone, cp.IsPrimary))
                        .FirstOrDefault(),
                    c.ContactPeople.Count,
                    c.Projects.Count
                ))
                .ToListAsync();

            return new PagedResultDto<CompanyListItemDto>(
                companies,
                query.Page,
                query.Limit,
                total
            );
        }

        public async Task<CompanyDetailDto> GetCompanyByIdAsync(Guid id)
        {
            var company = await _context.Companies
                .Include(c => c.ContactPeople
                    .OrderByDescending(cp => cp.IsPrimary)
                    .ThenBy(cp => cp.CreatedAt)
                    .ThenBy(cp => cp.Id))
                .Include(c => c.Projects)
                .FirstOrDefaultAsync(c => c.Id == id)
            ?? throw new NotFoundException(nameof(Company), id);

            return company.ToDetailDto();
        }

        public async Task<CompanyDetailDto> CreateCompanyAsync(CompanyCreateDto dto)
        {
            var company = new Company
            {
                Name = dto.Name,
                Nip = dto.Nip,
                Krs = dto.Krs,
                Regon = dto.Regon,
                Address = dto.Address
            };

            _context.Companies.Add(company);
            await _context.SaveChangesAsync();

            return company.ToDetailDto();
        }
        public async Task<CompanyDetailDto> UpdateCompanyAsync(Guid id, CompanyUpdateDto dto)
        {
            var company = await _context.Companies
                .Include(c => c.ContactPeople)
                .Include(p => p.Projects)
                .FirstOrDefaultAsync(c => c.Id == id)
                ?? throw new NotFoundException(nameof(Company), id);

            if (dto.SetProperties.Contains(nameof(dto.Name))) company.Name = dto.Name!;
            if (dto.SetProperties.Contains(nameof(dto.Nip))) company.Nip = dto.Nip;
            if (dto.SetProperties.Contains(nameof(dto.Krs))) company.Krs = dto.Krs;
            if (dto.SetProperties.Contains(nameof(dto.Regon))) company.Regon = dto.Regon;
            if (dto.SetProperties.Contains(nameof(dto.Address))) company.Address = dto.Address;

            await _context.SaveChangesAsync();

            return company.ToDetailDto();
        }

        public async Task DeleteCompanyAsync(Guid id)
        {
            var company = await _context.Companies.FirstOrDefaultAsync(c => c.Id == id)
                ?? throw new NotFoundException(nameof(Company), id);

            _context.Remove(company);
            await _context.SaveChangesAsync();

            return;
        }

        //notes
        public async Task<PagedResultDto<CompanyNoteDto>> GetCompanyNotesAsync(Guid id, CompanyNoteQueryDto query)
        {
            var baseQuery = _context.CompanyNotes.Where(n => n.CompanyId == id);
            var total = await baseQuery.CountAsync();

            var notesFromDb = await baseQuery
                .OrderByDescending(n => n.CreatedAt)
                .ThenBy(n => n.Id)
                .Skip((query.Page - 1) * query.Limit) 
                .Take(query.Limit)
                .Include(n => n.User)
                .ToListAsync();
            
            var notes = notesFromDb.Select(note => note.ToListItemDto());

            var  notesPaginated = new PagedResultDto<CompanyNoteDto>(notes, query.Page, query.Limit, total);
            return notesPaginated;
        }

        public async Task<CompanyNoteDto> CreateCompanyNoteAsync(Guid id, CompanyNoteCreateDto query, Guid authorId)
        {            
            var companyExist = await _context.Companies.AnyAsync(c => c.Id == id);
            
            if (!companyExist) 
            {
                throw new NotFoundException(nameof(Company), id);
            }

            // Autor to zalogowany użytkownik (Id z sesji przekazuje kontroler)
            var currentUser = await _context.Users.FirstOrDefaultAsync(u => u.Id == authorId)
                ?? throw new NotFoundException(nameof(User), authorId);

            var note = new CompanyNote
            {
                Id = Guid.NewGuid(),
                Content = query.Content,
                UserId = currentUser.Id,
                User = currentUser,
                CompanyId = id,
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow,
                IsDeleted = false
            };

            _context.CompanyNotes.Add(note);
            await _context.SaveChangesAsync();

            return note.ToListItemDto(); 
        }

        public async Task<CompanyNoteDto> UpdateCompanyNoteAsync(Guid id, Guid noteId, CompanyNoteUpdateDto dto)
        {
            var note = await _context.CompanyNotes
            .Include(n => n.User)
            .FirstOrDefaultAsync(n => n.Id == noteId && n.CompanyId == id)
            ?? throw new NotFoundException(nameof(CompanyNote), noteId);

            note.Content = dto.Content;

            await _context.SaveChangesAsync();

            return note.ToListItemDto();
        }

        public async Task DeleteCompanyNoteAsync(Guid id, Guid noteId)
        {
            var note = await _context.CompanyNotes.FirstOrDefaultAsync(n => n.CompanyId == id && n.Id == noteId)
                ?? throw new NotFoundException(nameof(CompanyNote), noteId);

            _context.Remove(note);
            await _context.SaveChangesAsync();
            return;
        }

        //Contacts

        public async Task<PagedResultDto<ContactPersonDto>> GetCompanyContactsAsync(Guid id, ContactPersonQueryDto query)
        {
            var baseQuery = _context.ContactPeople.Where(c => c.CompanyId == id);
            var total = await baseQuery.CountAsync();

            var contactsFromDb = await baseQuery
                .OrderByDescending(c => c.IsPrimary)
                    .ThenBy(n => n.CreatedAt)
                    .ThenBy(n => n.Id)
                .Skip((query.Page-1) * query.Limit)
                .Take(query.Limit)
                .ToListAsync();

            var contacts = contactsFromDb.Select(c => c.ToListItemDto());

            var contactsPaginated = new PagedResultDto<ContactPersonDto> (contacts, query.Page, query.Limit, total);
            return contactsPaginated;
        }

        public async Task<ContactPersonDto> CreateCompanyContactAsync(Guid id, ContactPersonCreateDto dto)
        {
            var companyExist = await _context.Companies.AnyAsync(c => c.Id == id);
            
            if (!companyExist) 
            {
                throw new NotFoundException(nameof(Company), id);
            }

            var contact = new ContactPerson{
                Id = Guid.NewGuid(),
                CompanyId = id,
                IsPrimary = dto.IsPrimary ?? false,
                Name = dto.Name,
                Role = dto.Role,
                Email = dto.Email,
                Phone = dto.Phone  
            };

            if (contact.IsPrimary)
            {
                await ClearOtherPrimaryContactsAsync(id, contact.Id);
            }

            _context.ContactPeople.Add(contact);
            await _context.SaveChangesAsync();

            return contact.ToContactPersonDto();
        }

        // Firma może mieć tylko jeden główny kontakt — zdejmujemy flagę z pozostałych.
        private async Task ClearOtherPrimaryContactsAsync(Guid companyId, Guid exceptContactId)
        {
            var otherPrimaries = await _context.ContactPeople
                .Where(c => c.CompanyId == companyId && c.IsPrimary && c.Id != exceptContactId)
                .ToListAsync();

            foreach (var other in otherPrimaries)
            {
                other.IsPrimary = false;
            }
        }

        public async Task<ContactPersonDto> UpdateCompanyContactAsync(Guid id, Guid contactId,  ContactPersonUpdateDto dto)
        {
            var contact = await _context.ContactPeople
                .FirstOrDefaultAsync(c => c.CompanyId == id && c.Id == contactId)
                ?? throw new NotFoundException(nameof(ContactPerson), contactId);

            if (dto.SetProperties.Contains(nameof(dto.Name))) contact.Name = dto.Name;
            if (dto.SetProperties.Contains(nameof(dto.Role))) contact.Role = dto.Role;
            if (dto.SetProperties.Contains(nameof(dto.Email))) contact.Email = dto.Email;
            if (dto.SetProperties.Contains(nameof(dto.Phone))) contact.Phone = dto.Phone;
            if (dto.SetProperties.Contains(nameof(dto.IsPrimary))) if (dto.IsPrimary != null) contact.IsPrimary = dto.IsPrimary.Value;

            if (contact.IsPrimary)
            {
                await ClearOtherPrimaryContactsAsync(id, contact.Id);
            }

            await _context.SaveChangesAsync();

            return contact.ToContactPersonDto();
        }

        public async Task DeleteCompanyContactAsync(Guid id, Guid contactId)
        {
            var contact = await _context.ContactPeople
                .FirstOrDefaultAsync(c => c.CompanyId == id && c.Id == contactId)
                ??throw new NotFoundException(nameof(ContactPerson), contactId);

            _context.ContactPeople.Remove(contact);
            await _context.SaveChangesAsync();
        
            return;
        }

        // Logs

        public async Task<PagedResultDto<CooperationLogDto>> GetCompanyLogsAsync(Guid id, CooperationLogQueryDto query)
        {
            var baseQuery = _context.CooperationLogs
                .Where(l => l.CompanyId == id);

            var total = await baseQuery.CountAsync();

            var logsFromDb = await baseQuery
                .Include(l => l.Author)
                .OrderByDescending(n => n.CreatedAt)
                .ThenBy(n => n.Id)
                .Skip((query.Page-1) * query.Limit)
                .Take(query.Limit)
                .ToListAsync();

            var logs = logsFromDb.Select(l => l.ToListItemDto());

            var contactsPaginated = new PagedResultDto<CooperationLogDto> (logs, query.Page, query.Limit, total);
            return contactsPaginated;
        }

        public async Task<CooperationLogDto> CreateCompanyLogAsync(Guid id, CooperationLogCreateDto dto, Guid authorId)
        {
            var companyExist = await _context.Companies.AnyAsync(c => c.Id == id);
            
            if (!companyExist) 
            {
                throw new NotFoundException(nameof(Company), id);
            }

            // Autor to zalogowany użytkownik (Id z sesji przekazuje kontroler)
            var currentUser = await _context.Users.FirstOrDefaultAsync(u => u.Id == authorId)
                ?? throw new NotFoundException(nameof(User), authorId);

            var log = new CooperationLog{
                Id = Guid.NewGuid(),
                CompanyId = id,
                AuthorId = currentUser.Id,
                Author = currentUser,
                Title = dto.Title,
                OldValue = dto.OldValue,
                NewValue = dto.NewValue,
                Description = dto.Description,
                IsDeleted = false,
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
            };

            _context.CooperationLogs.Add(log);
            await _context.SaveChangesAsync();
        
            return log.ToListItemDto();
        }

        public async Task<CooperationLogDto> UpdateCompanyLogAsync(Guid id, Guid logId, CooperationLogUpdateDto dto)
        {
            var log = await _context.CooperationLogs
                .Include(l => l.Author)
                .FirstOrDefaultAsync(l => l.Id == logId && l.CompanyId == id)
            ?? throw new NotFoundException(nameof(CooperationLog), logId);

            if (dto.SetProperties.Contains(nameof(dto.Title))) log.Title = dto.Title!;
            if (dto.SetProperties.Contains(nameof(dto.Description))) log.Description = dto.Description;
            if (dto.SetProperties.Contains(nameof(dto.OldValue))) log.OldValue = dto.OldValue;
            if (dto.SetProperties.Contains(nameof(dto.NewValue))) log.NewValue = dto.NewValue;
            await _context.SaveChangesAsync();

            return log.ToListItemDto();
        }

        public async Task DeleteCompanyLogAsync(Guid id, Guid logId)
        {
            var log = await _context.CooperationLogs.FirstOrDefaultAsync(l => l.Id == logId && l.CompanyId == id)
            ?? throw new NotFoundException(nameof(CooperationLog), logId);

            _context.CooperationLogs.Remove(log);
            await _context.SaveChangesAsync();
            return;
        }
    }
}
