import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { DashboardService } from '../services/dashboard.service';
@ApiTags('dashboard')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard)
@Controller()
export class DashboardController {
    constructor(private readonly service: DashboardService) { }
    @Get('all-dashboard-data')
    allDashboardData(@Req() r: Authed) {
        return this.service.allDashboardData(r.actor);
    }

    @Get('dashboard/investment-summary')
    investmentSummary(@Req() r: Authed) {
        return this.service.investmentSummary(r.actor);
    }

    @Get('dashboard')
    dashboard(
        @Req() r: Authed
    ) {
        return this.service.dashboard(r.actor);
    }

    @Get('user/dashboard-data')
    dashboardData(
        @Req() r: Authed
    ) {
        return this.service.dashboardData(r.actor);
    }
}
