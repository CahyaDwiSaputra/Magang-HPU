import { useEffect, useState } from 'react';

export type MasterSiteItem = {
    site_id: string;
    site_name: string;
    company_id?: string;
    company_name?: string;
    is_headoffice?: boolean;
};

let cachedSites: MasterSiteItem[] | null = null;

export function normalizeMasterSites(raw: any): MasterSiteItem[] {
    if (!raw) return [];
    const list: any[] = Array.isArray(raw) ? raw : Object.values(raw);
    return list
        .filter((s) => s && s.site_id)
        .map((s) => ({
            site_id: String(s.site_id).toUpperCase().trim(),
            site_name: String(s.site_name || s.site_id).trim(),
            company_id: s.company_id ? String(s.company_id).toUpperCase().trim() : undefined,
            company_name: s.company_name ? String(s.company_name).trim() : undefined,
            is_headoffice: Boolean(s.is_headoffice),
        }))
        .sort((a, b) => a.site_id.localeCompare(b.site_id));
}

export function useMasterSites(): MasterSiteItem[] {
    const [sites, setSites] = useState<MasterSiteItem[]>(cachedSites || []);

    useEffect(() => {
        if (cachedSites && cachedSites.length > 0) {
            setSites(cachedSites);
            return;
        }
        let cancelled = false;
        fetch('/api/dashcam/master-catalog')
            .then((r) => r.json())
            .then((data) => {
                if (cancelled) return;
                const list = normalizeMasterSites(data?.catalog?.sites);
                if (list.length > 0) {
                    cachedSites = list;
                    setSites(list);
                }
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, []);

    return sites;
}
