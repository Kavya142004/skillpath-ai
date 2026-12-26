import '@testing-library/jest-dom/vitest'

window.matchMedia = ((media: string) => ({ matches: false, media })) as never
