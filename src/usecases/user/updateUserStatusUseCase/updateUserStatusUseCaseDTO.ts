import Joi from 'joi';
import { Segments } from '../../../middleware/request-validator.middleware';
import { UserStatus } from '../../../entities';

export interface UpdateUserStatusDTO {
  userStatus: UserStatus;
}

export const updateUserStatusSchema = {
  [Segments.BODY]: Joi.object({
    userStatus: Joi.string().valid('online', 'away', 'offline').required(),
  }).required(),
};
