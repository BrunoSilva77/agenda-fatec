using AgendaFatec.Application.DTOs;
using AgendaFatec.Application.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace AgendaFatec.Api.Controllers;

[ApiController]
[Route("api/admin")]
public class AdminController : ControllerBase
{
    private readonly IAdminService _adminService;

    public AdminController(IAdminService adminService)
    {
        _adminService = adminService;
    }

    [HttpGet("usuarios")]
    public async Task<IActionResult> ListarUsuarios()
    {
        var usuarios = await _adminService.ListarUsuariosAsync();
        return Ok(usuarios);
    }

    [HttpPatch("usuarios/{id:guid}/perfil")]
    public async Task<IActionResult> AlterarPerfil(Guid id, [FromBody] AlterarPerfilUsuarioDto dto)
    {
        try
        {
            var ip = HttpContext.Connection.RemoteIpAddress?.ToString();
            var usuario = await _adminService.AlterarPerfilAsync(id, dto, ip);
            return Ok(usuario);
        }
        catch (UnauthorizedAccessException ex) { return StatusCode(StatusCodes.Status403Forbidden, new { mensagem = ex.Message }); }
        catch (KeyNotFoundException ex) { return NotFound(new { mensagem = ex.Message }); }
        catch (ArgumentException ex) { return BadRequest(new { mensagem = ex.Message }); }
        catch (InvalidOperationException ex) { return BadRequest(new { mensagem = ex.Message }); }
    }

    [HttpGet("configuracoes/agendamento")]
    public async Task<IActionResult> ObterConfiguracao()
    {
        var config = await _adminService.ObterConfiguracaoAsync();
        return Ok(config);
    }

    [HttpPut("configuracoes/agendamento")]
    public async Task<IActionResult> AtualizarConfiguracao([FromBody] AtualizarConfiguracaoAgendamentoDto dto)
    {
        try
        {
            var ip = HttpContext.Connection.RemoteIpAddress?.ToString();
            var config = await _adminService.AtualizarConfiguracaoAsync(dto, ip);
            return Ok(config);
        }
        catch (UnauthorizedAccessException ex) { return StatusCode(StatusCodes.Status403Forbidden, new { mensagem = ex.Message }); }
        catch (ArgumentException ex) { return BadRequest(new { mensagem = ex.Message }); }
    }

    [HttpGet("solicitacoes-permissao")]
    public async Task<IActionResult> ListarSolicitacoes([FromQuery] Guid solicitanteId)
    {
        try
        {
            var solicitacoes = await _adminService.ListarSolicitacoesAsync(solicitanteId);
            return Ok(solicitacoes);
        }
        catch (UnauthorizedAccessException ex) { return StatusCode(StatusCodes.Status403Forbidden, new { mensagem = ex.Message }); }
    }

    [HttpPost("solicitacoes-permissao")]
    public async Task<IActionResult> CriarSolicitacao([FromBody] CriarSolicitacaoPermissaoDto dto)
    {
        try
        {
            var ip = HttpContext.Connection.RemoteIpAddress?.ToString();
            var solicitacao = await _adminService.CriarSolicitacaoAsync(dto, ip);
            return StatusCode(StatusCodes.Status201Created, solicitacao);
        }
        catch (KeyNotFoundException ex) { return NotFound(new { mensagem = ex.Message }); }
        catch (InvalidOperationException ex) { return Conflict(new { mensagem = ex.Message }); }
    }

    [HttpPost("solicitacoes-permissao/{id:guid}/resolver")]
    public async Task<IActionResult> ResolverSolicitacao(Guid id, [FromBody] ResolverSolicitacaoPermissaoDto dto)
    {
        try
        {
            var ip = HttpContext.Connection.RemoteIpAddress?.ToString();
            var solicitacao = await _adminService.ResolverSolicitacaoAsync(id, dto, ip);
            return Ok(solicitacao);
        }
        catch (UnauthorizedAccessException ex) { return StatusCode(StatusCodes.Status403Forbidden, new { mensagem = ex.Message }); }
        catch (KeyNotFoundException ex) { return NotFound(new { mensagem = ex.Message }); }
        catch (InvalidOperationException ex) { return BadRequest(new { mensagem = ex.Message }); }
    }

    [HttpGet("emails-notificacao")]
    public async Task<IActionResult> ListarEmailsNotificacao()
    {
        var emails = await _adminService.ListarEmailsNotificacaoAsync();
        return Ok(emails);
    }
}
