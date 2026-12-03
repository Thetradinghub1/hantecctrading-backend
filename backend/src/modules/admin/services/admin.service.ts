import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../../infrastructure/database/database.service';
@Injectable()
export class AdminService {
    constructor(private readonly db: DatabaseService) { }
    async adminDashboard() { const names = ['users', 'deposits', 'withdrawals', 'plans', 'investments', 'traders', 'copies', 'transactions']; const counts = await Promise.all(names.map(n => this.db.c(n).countDocuments(n === 'users' ? { status: { $ne: 'deleted' } } : {}))); return { mode: 'simulation', counts: Object.fromEntries(names.map((n, i) => [n, counts[i]])) }; }
}
