/*
 * VAEM - Asset manager
 * Copyright (C) 2026  Wouter van de Molengraft
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import type { Model, Document, Types } from 'mongoose'
import { Schema, model } from 'mongoose'

import archive from './methods/archive.js'
import synchronise from './statics/synchronise.js'
import postRemove from './post/deleteOne.js'
import preSave from './pre/save.js'
import { config } from '#~/config.js'
import type { ITimestamps } from '#~/types/ITimestamps.js'

export const root = `${config.root}/var/files`
export const archiveRoot = `${config.root}/var/archive`

export interface IFile extends ITimestamps {
  name: string
  size: number
  type: 'unknown' | 'video' | 'subtitle'
  sourceSize: number
  uploadComplete: boolean
}

export interface IFileVirtuals {
  path: string
  archivePath: string
}

type IFileMethods = {
  archive: () => Promise<void>
}

export type FileDocument = Document<Types.ObjectId, object, IFile, IFileVirtuals> & IFile & IFileVirtuals & IFileMethods

export type FileModelType = Model<IFile, object, IFileMethods, IFileVirtuals> & {
  synchronise(): Promise<void>
}

const schema = new Schema<IFile, FileModelType, IFileMethods, object, IFileVirtuals>({
  name: String,
  size: {
    type: Number,
    default: 0,
  },
  type: {
    type: String,
    enum: ['unknown', 'video', 'subtitle'],
    default: 'unknown',
  },
  sourceSize: {
    type: Number,
    default: 0,
  },
  uploadComplete: Boolean,
}, {
  timestamps: true,
})

export type FileSchema = typeof schema

schema.virtual('path').get(function () {
  return `${root}/${this.name}`
})

schema.virtual('archivePath').get(function () {
  return `${archiveRoot}/${this.name}`
})

synchronise(schema, root)
archive(schema)
postRemove(schema)
preSave(schema)

export const File = model<IFile, FileModelType>('File', schema)
