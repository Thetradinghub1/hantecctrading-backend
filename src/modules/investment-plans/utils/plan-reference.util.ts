const publicIds: Record<string, string> = {
    bronze: 'bronze',
    'elite 1': 'elite1',
    gold: 'gold',
    'pro iv': 'pro4',
    silver: 'silver',
};

export function publicPlanId(plan: { _id: string; name: string }): string {
    return publicIds[String(plan.name).trim().toLowerCase()] ?? plan._id;
}

export function planReferenceKey(value: string): string {
    const key = value.toLowerCase().replace(/[^a-z0-9]/g, '');
    return key === 'pro4' ? 'proiv' : key;
}
