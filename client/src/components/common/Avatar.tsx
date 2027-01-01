import React, { useEffect, useSyncExternalStore } from 'react'
import {
    ensureProfilePictureSrc,
    getProfilePictureCacheVersion,
    peekProfilePictureSrc,
    subscribeProfilePictureCache,
} from '../../lib/profilePictureCache'

type AvatarSize = 'sm' | 'md' | 'lg' | 'xl' | 'xs'

const sizeClassMap: Record<AvatarSize, string> = {
    xs: 'h-6 w-6 text-[10px]',
    sm: 'h-8 w-8 text-sm',
    md: 'h-9 w-9 text-base',
    lg: 'h-11 w-11 text-lg',
    xl: 'h-20 w-20 text-xl',
}

interface AvatarProps {
    initials: string
    size?: AvatarSize
    className?: string
    bgClassName?: string
    textClassName?: string
    imageSrc?: string | null
}

function isApiProfilePicture(src: string) {
    return src.includes('/api/users/') && src.includes('/profile-picture')
}

function useResolvedAvatarSrc(imageSrc: string | null) {
    useSyncExternalStore(
        subscribeProfilePictureCache,
        getProfilePictureCacheVersion,
        getProfilePictureCacheVersion,
    )

    useEffect(() => {
        if (!imageSrc || !isApiProfilePicture(imageSrc)) return
        if (peekProfilePictureSrc(imageSrc)) return
        void ensureProfilePictureSrc(imageSrc)
    }, [imageSrc])

    if (!imageSrc) return null
    if (!isApiProfilePicture(imageSrc)) return imageSrc
    return peekProfilePictureSrc(imageSrc)
}

const Avatar: React.FC<AvatarProps> = ({
    initials,
    size = 'md',
    className = '',
    bgClassName = 'bg-scrumdone-blue-main',
    textClassName = 'text-white',
    imageSrc = null,
}) => {
    const normalizedInitials = initials.trim().slice(0, 3).toUpperCase()
    const resolvedSrc = useResolvedAvatarSrc(imageSrc)

    if (resolvedSrc) {
        return (
            <img
                src={resolvedSrc}
                alt=""
                className={`rounded-full object-cover ${sizeClassMap[size]} ${className}`}
                aria-label={`Avatar ${normalizedInitials}`}
            />
        )
    }

    return (
        <div
            className={`flex items-center justify-center rounded-full font-semibold ${sizeClassMap[size]} ${bgClassName} ${textClassName} ${className}`}
            aria-label={`Avatar ${normalizedInitials}`}
        >
            {normalizedInitials}
        </div>
    )
}

export default Avatar
