import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
@ApiTags('System')
@Controller()
export class HealthController {
    @Get('health')
    health() {
        return { ok: true, mode: 'simulation' };
    }
}
