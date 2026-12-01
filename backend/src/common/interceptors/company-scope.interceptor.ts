import { ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { CallHandler, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';

/**
 * Fase 3 (empresa ativa confiável): nenhum `companyId` vindo do cliente — query ou
 * body — passa sem ser empresa do usuário autenticado. É a rede única para os 6
 * módulos que consultavam por companyId de confiança (search, workload, calendar,
 * insights, task-templates, reports) e vale também para endpoints futuros.
 * A identidade continua vindo do token; aqui só se confere a alegação do cliente.
 */
@Injectable()
export class CompanyScopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest();
    const companies: { companyId: string }[] | undefined = req.user?.companies;
    if (!companies) return next.handle(); // rota pública ou sem auth — nada a conferir

    const claimed = req.query?.companyId ?? req.body?.companyId;
    if (typeof claimed === 'string' && claimed && !companies.some((c) => c.companyId === claimed)) {
      throw new ForbiddenException('Você não é membro desta empresa');
    }
    return next.handle();
  }
}
