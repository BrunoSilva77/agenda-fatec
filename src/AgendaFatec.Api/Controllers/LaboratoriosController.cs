using AgendaFatec.Application.DTOs;
using AgendaFatec.Application.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace AgendaFatec.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class LaboratoriosController : ControllerBase
{
    private readonly ILaboratorioService _laboratorioService;

    public LaboratoriosController(ILaboratorioService laboratorioService)
    {
        _laboratorioService = laboratorioService;
    }

    /// <summary>
    /// Lista todos os laboratórios institucionais (Laboratórios 1, 2, 9 e 10).
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(IEnumerable<LaboratorioDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> Listar()
    {
        var labs = await _laboratorioService.ListarLaboratoriosAsync();
        return Ok(labs);
    }

    /// <summary>
    /// Obtém os dados de um laboratório pelo número/ID (1, 2, 9 ou 10).
    /// </summary>
    [HttpPost]
    [ProducesResponseType(typeof(LaboratorioDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> Criar([FromBody] CriarLaboratorioDto dto)
    {
        var ipOrigem = HttpContext.Connection.RemoteIpAddress?.ToString();
        try { var laboratorio = await _laboratorioService.CriarAsync(dto, ipOrigem); return CreatedAtAction(nameof(ObterPorId), new { id = laboratorio.Id }, laboratorio); }
        catch (ArgumentException ex) { return BadRequest(new { mensagem = ex.Message }); }
        catch (InvalidOperationException ex) { return Conflict(new { mensagem = ex.Message }); }
        catch (UnauthorizedAccessException ex) { return StatusCode(StatusCodes.Status403Forbidden, new { mensagem = ex.Message }); }
    }

    /// <summary>
    /// Atualiza os dados de uma sala existente (nome, capacidade, perfil, cor e e-mails de notificação).
    /// Restrito à Coordenação/Administração.
    /// </summary>
    [HttpPut("{id:int}")]
    [ProducesResponseType(typeof(LaboratorioDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Atualizar(int id, [FromBody] AtualizarLaboratorioDto dto)
    {
        var ipOrigem = HttpContext.Connection.RemoteIpAddress?.ToString();
        try
        {
            var laboratorio = await _laboratorioService.AtualizarAsync(id, dto, ipOrigem);
            return Ok(laboratorio);
        }
        catch (ArgumentException ex) { return BadRequest(new { mensagem = ex.Message }); }
        catch (KeyNotFoundException ex) { return NotFound(new { mensagem = ex.Message }); }
        catch (InvalidOperationException ex) { return Conflict(new { mensagem = ex.Message }); }
        catch (UnauthorizedAccessException ex) { return StatusCode(StatusCodes.Status403Forbidden, new { mensagem = ex.Message }); }
    }

    /// <summary>
    /// Exclui uma sala e sua grade customizada. Restrito à Coordenação/Administração.
    /// Recusado quando a sala ainda possui reservas ativas (histórico preservado para auditoria LGPD).
    /// </summary>
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Excluir(int id, [FromQuery] Guid solicitanteId)
    {
        var ipOrigem = HttpContext.Connection.RemoteIpAddress?.ToString();
        try
        {
            await _laboratorioService.ExcluirAsync(id, solicitanteId, ipOrigem);
            return NoContent();
        }
        catch (KeyNotFoundException ex) { return NotFound(new { mensagem = ex.Message }); }
        catch (InvalidOperationException ex) { return BadRequest(new { mensagem = ex.Message }); }
        catch (UnauthorizedAccessException ex) { return StatusCode(StatusCodes.Status403Forbidden, new { mensagem = ex.Message }); }
    }

    [HttpGet("{id:int}")]
    [ProducesResponseType(typeof(LaboratorioDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ObterPorId(int id)
    {
        var lab = await _laboratorioService.ObterPorIdAsync(id);
        if (lab == null) return NotFound(new { Mensagem = $"Laboratório {id} não encontrado." });
        return Ok(lab);
    }

    /// <summary>
    /// Retorna a grade oficial de slots de horários do laboratório.
    /// Para os Laboratórios 1 e 2, retorna slots adaptados para a grade da ETEC se cadastrados.
    /// </summary>
    [HttpGet("{id:int}/grade")]
    [ProducesResponseType(typeof(IEnumerable<SlotHorarioDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ObterGrade(int id)
    {
        try
        {
            var slots = await _laboratorioService.ObterGradeLaboratorioAsync(id);
            return Ok(slots);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { Mensagem = ex.Message });
        }
    }
}
