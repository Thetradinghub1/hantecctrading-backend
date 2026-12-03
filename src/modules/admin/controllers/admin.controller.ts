import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from '../../../common/guards/admin.guard';
import { AuthGuard } from '../../../common/guards/auth.guard';
import { AdminService } from '../services/admin.service';
@ApiTags('Admin / admin')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard, AdminGuard)
@Controller('admin')
export class AdminController {
    constructor(private readonly service: AdminService) { }
    @Get('dashboard')
    dashboard() {
        return this.service.adminDashboard();
    }
}
