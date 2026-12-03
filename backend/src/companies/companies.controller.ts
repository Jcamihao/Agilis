import {
  Controller, Get, Post, Put, Delete, HttpCode, Body, Param, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CompaniesService } from './companies.service';
import { CreateCompanyDto } from './dto/create-company.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('companies')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Controller('companies')
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Get()
  @ApiOperation({ summary: 'Listar empresas do usuário' })
  findAll(@CurrentUser('id') userId: string) {
    return this.companiesService.findAll(userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar empresa por ID' })
  findOne(@Param('id') id: string, @CurrentUser('id') userId: string) {
    return this.companiesService.findOne(id, userId);
  }

  @Post()
  @ApiOperation({ summary: 'Criar nova empresa' })
  create(@Body() dto: CreateCompanyDto, @CurrentUser('id') userId: string) {
    return this.companiesService.create(dto, userId);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Atualizar empresa' })
  update(@Param('id') id: string, @Body() dto: CreateCompanyDto, @CurrentUser('id') userId: string) {
    return this.companiesService.update(id, dto, userId);
  }

  @Delete(':id')
  @HttpCode(200)
  @ApiOperation({ summary: 'Excluir empresa e todos os seus dados (apenas o OWNER da empresa)' })
  remove(@Param('id') id: string, @CurrentUser('id') userId: string) {
    return this.companiesService.remove(id, userId);
  }

  @Get('dashboard/aggregate')
  @ApiOperation({ summary: 'Estatísticas do dashboard no Modo Geral (todas as empresas do usuário)' })
  getDashboardAggregate(@CurrentUser('id') userId: string) {
    return this.companiesService.getDashboardStatsAll(userId);
  }

  @Get(':id/dashboard')
  @ApiOperation({ summary: 'Estatísticas do dashboard' })
  getDashboard(@Param('id') id: string, @CurrentUser('id') userId: string) {
    return this.companiesService.getDashboardStats(id, userId);
  }
}
