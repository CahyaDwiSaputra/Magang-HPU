import React from 'react';

interface VehicleDirectionIconProps {
    heading?: number;
    type?: string;
    isSelected?: boolean;
    dotColor?: string;
    size?: number;
}

/**
 * Top-down vehicle icon rotated by GPS heading (degrees clockwise from North)
 * so operators can immediately see the direction of travel on the map.
 */
export function VehicleDirectionIcon({
    heading = 0,
    type = 'DT',
    isSelected = false,
    dotColor = '#2563EB',
    size = 34,
}: VehicleDirectionIconProps) {
    const isExca = type === 'EXCA';
    const isFuel = type === 'FT';
    const fill = isSelected ? '#2563EB' : isExca ? '#D97706' : isFuel ? '#059669' : '#0F172A';
    const ring = isSelected ? '#93C5FD' : '#FFFFFF';

    return (
        <div
            className="relative flex items-center justify-center transition-transform duration-300"
            style={{ width: size, height: size, transform: `rotate(${heading}deg)` }}
        >
            <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className="drop-shadow-md">
                <circle cx="18" cy="18" r="15" fill={ring} fillOpacity="0.92" stroke={dotColor} strokeWidth="2.5" />
                {/* Direction nose arrow pointing North (0 deg) */}
                <path d="M18 2L22 8H14L18 2Z" fill={dotColor} />
                {isExca ? (
                    <g>
                        <rect x="12" y="13" width="12" height="14" rx="2.5" fill={fill} />
                        <rect x="16" y="7" width="4" height="8" rx="1" fill="#F59E0B" />
                    </g>
                ) : (
                    <g>
                        {/* Cab + Dump vessel top-down */}
                        <rect x="12" y="9" width="12" height="6" rx="2" fill={fill} />
                        <rect x="13" y="10" width="10" height="3" rx="1" fill="#38BDF8" fillOpacity="0.75" />
                        <rect x="11.5" y="16" width="13" height="12" rx="2" fill={fill} />
                    </g>
                )}
            </svg>
        </div>
    );
}
