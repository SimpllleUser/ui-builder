import { LogicMode } from '../enums'
import type { Project } from '../types'

export const isScriptProject = (project: Pick<Project, 'logic'>) => project.logic === LogicMode.Script
