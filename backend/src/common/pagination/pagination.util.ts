export function pageOf<T>(a: T[], page: number) { return { data: a.slice((page - 1) * 10, page * 10), pagination: pagination(page, a.length) }; }
export function pagination(page: number, total: number) { return { page, limit: 10, total, totalPages: Math.ceil(total / 10), hasNextPage: page * 10 < total, hasPreviousPage: page > 1 }; }
