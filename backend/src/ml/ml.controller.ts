import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MlService } from './ml.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('ml')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Controller('ml')
export class MlController {
  constructor(private readonly service: MlService) {}

  @Get('forecast')
  @ApiOperation({ summary: 'Previsão de risco/carga/gargalo (Selah primeiro; sem dados ou sem Selah, baseline documentado)' })
  forecast(@CurrentUser('id') userId: string, @Query('companyId') companyId?: string) {
    return this.service.forecast(userId, companyId || undefined);
  }
}
