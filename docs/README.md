# Документация Riff Battle

## Лабораторные работы

| Работа | Документ | Состояние |
| --- | --- | --- |
| № 1. Запуск проекта | [00-project.md](00-project.md) | Паспорт, результаты подготовки, карта функций, риски и план семестра |
| № 1. Отчёт | [Запуск проекта](lab-1/README.md) | Выполненная подготовка каркаса, локальные проверки и план дальнейших работ |
| № 1. Работа с issues | [Заготовки issues](lab-1/issues.md) | `product` и три вопроса; публикация не подтверждена |
| № 2. Требования и модели | [01-requirements.md](01-requirements.md) | Версия 1.0: FR, NFR, US и семь моделей системы |
| № 3. Контракт интерфейса | [interface-contract.md](interface-contract.md) | `POST /rounds/{id}/votes`: вход, успех 201 и отказ 403 при голосе за свой рифф |
| № 6. Выпуск | [04-testing.md](04-testing.md), [05-deployment.md](05-deployment.md) | Таблица обязательных FR и запуск `app` / `tests` из `docker-compose.yaml` |

## Технические инструкции

- [Архитектура каркаса](../README.md#architecture).
- [Разработка](../README.md#development).
- [Docker и Compose](../README.md#docker).
- [CI](../README.md#ci).
- [Порядок ведения ADR](adr/README.md).
- [Диаграмма контекста: исходник Mermaid](diagrams/lab-1-context.mmd).
