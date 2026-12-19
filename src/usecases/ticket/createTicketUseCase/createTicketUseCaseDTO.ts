import Joi from "joi";
import { Segments } from "../../../middleware/request-validator.middleware";

export interface createTicketUseCaseDTO {
    clientId: string;
    channelId: string;
    departmentId: string;
    companyId?: string;
}

export const createTicketSchema = {
    [Segments.BODY]: Joi.object({
        clientId: Joi.string().guid({ version: ['uuidv4', 'uuidv5'] }).required(),
        channelId: Joi.string().guid({ version: ['uuidv4', 'uuidv5'] }).required(),
        departmentId: Joi.string().guid({ version: ['uuidv4', 'uuidv5'] }).required(),
        companyId: Joi.string().guid({ version: ['uuidv4', 'uuidv5'] }).optional(),
    }).required(),
}