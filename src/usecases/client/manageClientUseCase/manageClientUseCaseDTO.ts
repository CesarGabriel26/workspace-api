import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';
import { ClientIdentityType } from '../../../entities';

export interface CreateClientDTO {
  name: string;
  phone?: string | null;
  email?: string | null;
  companyId?: string | null;
  roleLabel?: string | null;
  identity?: {
    channelId: string;
    identityType: ClientIdentityType;
    externalId: string;
    metadata?: Record<string, unknown>;
  };
}

export interface UpdateClientDTO {
  name?: string;
  phone?: string | null;
  email?: string | null;
}

export interface MergeClientsDTO {
  targetClientId: string;
}

export const clientIdParamSchema = {
  [Segments.PARAMS]: Joi.object({
    clientId: Joi.string().uuid().required(),
  }).required(),
};

export const createClientSchema = {
  [Segments.BODY]: Joi.object({
    name: Joi.string().trim().min(1).max(255).required(),
    phone: Joi.string().trim().max(64).allow('', null),
    email: Joi.string().trim().lowercase().email().allow('', null),
    companyId: Joi.string().uuid().allow(null),
    roleLabel: Joi.string().trim().max(120).allow('', null),
    identity: Joi.object({
      channelId: Joi.string().uuid().required(),
      identityType: Joi.string()
        .valid('whatsapp_phone', 'whatsapp_lid', 'webchat_visitor', 'erp_user', 'email', 'other')
        .required(),
      externalId: Joi.string().trim().min(1).max(180).required(),
      metadata: Joi.object().default({}),
    }),
  }).required(),
};

export const updateClientSchema = {
  [Segments.PARAMS]: Joi.object({
    clientId: Joi.string().uuid().required(),
  }).required(),
  [Segments.BODY]: Joi.object({
    name: Joi.string().trim().min(1).max(255),
    phone: Joi.string().trim().max(64).allow('', null),
    email: Joi.string().trim().lowercase().email().allow('', null),
  })
    .min(1)
    .required(),
};

export const mergeClientsSchema = {
  [Segments.PARAMS]: Joi.object({
    clientId: Joi.string().uuid().required(),
  }).required(),
  [Segments.BODY]: Joi.object({
    targetClientId: Joi.string().uuid().required(),
  }).required(),
};
