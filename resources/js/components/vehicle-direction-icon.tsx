import React from 'react';

interface VehicleDirectionIconProps {
    heading?: number;
    type?: string;
    isSelected?: boolean;
    dotColor?: string;
    size?: number;
}

/**
 * Detailed top-down mining equipment icons rotated by GPS heading (0 deg = North)
 * so operators can distinguish Dump Trucks, Excavators, and Fuel/Water Trucks at a glance.
 */
export function VehicleDirectionIcon({
    heading = 0,
    type = 'DT',
    isSelected = false,
    dotColor = '#10B981',
    size = 42,
}: VehicleDirectionIconProps) {
    const upperType = (type || 'DT').toUpperCase();
    const isExca = upperType === 'EXCA' || upperType.startsWith('EX');
    const isTanker = upperType === 'FT' || upperType === 'WT';
    const isHd = upperType === 'HD';

    return (
        <div
            className="relative flex items-center justify-center transition-transform duration-300"
            style={{ width: size, height: size, transform: `rotate(${heading}deg)` }}
        >
            {isSelected && (
                <span className="absolute inset-0 rounded-full bg-blue-500/25 ring-2 ring-blue-400 animate-pulse pointer-events-none" />
            )}

            <svg
                width={size}
                height={size}
                viewBox="0 0 48 48"
                fill="none"
                style={{ filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.65))' }}
            >
                {/* Soft directional heading beam ahead of the unit */}
                <path d="M24 1L32 12H16L24 1Z" fill={isSelected ? '#60A5FA' : dotColor} fillOpacity="0.35" />
                <path d="M24 3L27.5 8.5H20.5L24 3Z" fill={isSelected ? '#3B82F6' : dotColor} stroke="#FFFFFF" strokeWidth="1" />

                {isExca ? (
                    /* CRAWLER EXCAVATOR (Top-Down) */
                    <g>
                        {/* Left & right crawler tracks */}
                        <rect x="11" y="16" width="6.5" height="26" rx="2.5" fill="#1E293B" stroke="#FFFFFF" strokeWidth="1.2" />
                        <rect x="30.5" y="16" width="6.5" height="26" rx="2.5" fill="#1E293B" stroke="#FFFFFF" strokeWidth="1.2" />
                        {/* Track treads */}
                        <path d="M12 21H16.5M12 26H16.5M12 31H16.5M12 36H16.5M31.5 21H36M31.5 26H36M31.5 31H36M31.5 36H36" stroke="#64748B" strokeWidth="1.2" />
                        {/* Rotating upper house / counterweight */}
                        <rect x="15" y="21" width="18" height="17" rx="3.5" fill={isSelected ? '#2563EB' : '#F59E0B'} stroke="#FFFFFF" strokeWidth="1.3" />
                        <path d="M16.5 33.5H31.5" stroke="#78350F" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />
                        {/* Operator cab (left side) */}
                        <rect x="16.5" y="22.5" width="6.5" height="8" rx="1.5" fill="#0F172A" />
                        <rect x="17.5" y="23.2" width="4.5" height="3.2" rx="0.8" fill="#38BDF8" />
                        {/* Articulated boom + stick + bucket pointing forward (heading direction) */}
                        <rect x="22" y="10.5" width="4.5" height="16" rx="1.8" fill={isSelected ? '#60A5FA' : '#FBBF24'} stroke="#FFFFFF" strokeWidth="1.1" />
                        <path d="M20.5 7.5H28L26.8 11.5H21.7L20.5 7.5Z" fill="#334155" stroke="#FFFFFF" strokeWidth="1.1" />
                        {/* Status beacon */}
                        <circle cx="29" cy="25" r="2.3" fill={dotColor} stroke="#FFFFFF" strokeWidth="1" />
                    </g>
                ) : isTanker ? (
                    /* FUEL / WATER TANKER TRUCK (Top-Down) */
                    <g>
                        {/* 6 Heavy tires */}
                        <rect x="12" y="13" width="3.5" height="6.5" rx="1" fill="#0F172A" stroke="#CBD5E1" strokeWidth="0.8" />
                        <rect x="32.5" y="13" width="3.5" height="6.5" rx="1" fill="#0F172A" stroke="#CBD5E1" strokeWidth="0.8" />
                        <rect x="11.5" y="27" width="4" height="6.5" rx="1" fill="#0F172A" stroke="#CBD5E1" strokeWidth="0.8" />
                        <rect x="32.5" y="27" width="4" height="6.5" rx="1" fill="#0F172A" stroke="#CBD5E1" strokeWidth="0.8" />
                        <rect x="11.5" y="34.5" width="4" height="6.5" rx="1" fill="#0F172A" stroke="#CBD5E1" strokeWidth="0.8" />
                        <rect x="32.5" y="34.5" width="4" height="6.5" rx="1" fill="#0F172A" stroke="#CBD5E1" strokeWidth="0.8" />
                        {/* Front cab */}
                        <rect x="15" y="10.5" width="18" height="11" rx="3" fill={isSelected ? '#2563EB' : '#059669'} stroke="#FFFFFF" strokeWidth="1.3" />
                        {/* Windshield */}
                        <path d="M17 12.2H31L29.8 15.2H18.2L17 12.2Z" fill="#BAE6FD" />
                        {/* Cylindrical Tanker Body */}
                        <rect x="15" y="22.5" width="18" height="20" rx="5" fill="#F8FAFC" stroke="#FFFFFF" strokeWidth="1.3" />
                        <rect x="15.6" y="23.2" width="16.8" height="18.6" rx="4.4" fill={isSelected ? '#DBEAFE' : '#D1FAE5'} stroke="#059669" strokeWidth="1.2" />
                        {/* Manhole hatches */}
                        <circle cx="24" cy="28" r="2.2" fill="#047857" stroke="#FFFFFF" strokeWidth="0.9" />
                        <circle cx="24" cy="36" r="2.2" fill="#047857" stroke="#FFFFFF" strokeWidth="0.9" />
                        {/* Status beacon */}
                        <circle cx="24" cy="18.5" r="2.3" fill={dotColor} stroke="#FFFFFF" strokeWidth="1" />
                    </g>
                ) : (
                    /* MINING DUMP TRUCK / RIGID HAULER HD (Top-Down) */
                    <g>
                        {/* Front & Dual Rear Tires */}
                        <rect x={isHd ? 10 : 11.5} y="12.5" width="3.8" height="6.8" rx="1.2" fill="#0F172A" stroke="#E2E8F0" strokeWidth="0.8" />
                        <rect x={isHd ? 34.2 : 32.7} y="12.5" width="3.8" height="6.8" rx="1.2" fill="#0F172A" stroke="#E2E8F0" strokeWidth="0.8" />
                        <rect x={isHd ? 9.5 : 11} y="27" width="4.4" height="6.5" rx="1.1" fill="#0F172A" stroke="#E2E8F0" strokeWidth="0.8" />
                        <rect x={isHd ? 34.1 : 32.6} y="27" width="4.4" height="6.5" rx="1.1" fill="#0F172A" stroke="#E2E8F0" strokeWidth="0.8" />
                        <rect x={isHd ? 9.5 : 11} y="34.5" width="4.4" height="6.5" rx="1.1" fill="#0F172A" stroke="#E2E8F0" strokeWidth="0.8" />
                        <rect x={isHd ? 34.1 : 32.6} y="34.5" width="4.4" height="6.5" rx="1.1" fill="#0F172A" stroke="#E2E8F0" strokeWidth="0.8" />

                        {/* Front Bumper & Headlights */}
                        <rect x="15.5" y="9.5" width="17" height="3" rx="1.2" fill="#334155" stroke="#FFFFFF" strokeWidth="0.9" />
                        <rect x="16.5" y="9.8" width="3" height="1.6" rx="0.5" fill="#FEF08A" />
                        <rect x="28.5" y="9.8" width="3" height="1.6" rx="0.5" fill="#FEF08A" />

                        {/* Tractor Cab */}
                        <rect x="15.2" y="11.5" width="17.6" height="9.5" rx="2.5" fill={isSelected ? '#2563EB' : (isHd ? '#EAB308' : '#FFFFFF')} stroke="#0F172A" strokeWidth="1.2" />
                        {/* Panoramic Windshield */}
                        <path d="M17.2 12.8H30.8L29.6 15.8H18.4L17.2 12.8Z" fill="#0EA5E9" stroke="#0F172A" strokeWidth="0.7" />

                        {/* Ribbed Dump Vessel / Bak */}
                        <rect
                            x={isHd ? 12.5 : 14}
                            y="21"
                            width={isHd ? 23 : 20}
                            height="21.5"
                            rx="2.5"
                            fill={isSelected ? '#1D4ED8' : (isHd ? '#CA8A04' : '#334155')}
                            stroke="#FFFFFF"
                            strokeWidth="1.3"
                        />
                        {/* Dump Vessel Canopy Extension over Cab + Ribs */}
                        <rect x={isHd ? 13.5 : 15} y="19" width={isHd ? 21 : 18} height="3.2" rx="1" fill={isSelected ? '#3B82F6' : (isHd ? '#FACC15' : '#475569')} stroke="#FFFFFF" strokeWidth="0.9" />
                        <path
                            d={isHd ? 'M15 26H33M15 31H33M15 36H33' : 'M16.5 26H31.5M16.5 31H31.5M16.5 36H31.5'}
                            stroke="#FFFFFF"
                            strokeOpacity="0.35"
                            strokeWidth="1.3"
                            strokeLinecap="round"
                        />

                        {/* Status LED Beacon on Cab Roof */}
                        <circle cx="24" cy="17.3" r="2.4" fill={dotColor} stroke="#FFFFFF" strokeWidth="1" />
                    </g>
                )}
            </svg>
        </div>
    );
}
