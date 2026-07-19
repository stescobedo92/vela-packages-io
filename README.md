# Vela Packages

A modern package gallery for the [Vela](https://stescobedo92.github.io/VelaMiniCompiler/) programming language — inspired by [nuget.org](https://www.nuget.org/), built with Angular.

## Features

- Home hero with brand-first search and gallery stats
- Package browse with filters (type, targets, prerelease, sort)
- Advanced search syntax: `tag:`, `author:`, `id:`
- Package detail pages (README, versions, dependencies, targets)
- Upload / publish guidance
- Gallery statistics and publisher profiles
- Responsive layout for mobile, tablet, and desktop

## Stack

- Angular 20 (standalone components, lazy routes, signals)
- SCSS design system (Syne + Manrope)
- In-memory mock registry data (ready to swap for a real API)

## Develop

```bash
npm install
npm start
```

Open `http://localhost:4200/`.

```bash
npm run build
```

## Project layout

```
src/app/
  core/          models, mock data, PackageService
  layout/        site header & footer
  shared/        package card, pipes
  features/      home, packages, detail, publish, stats, docs, profile
```
