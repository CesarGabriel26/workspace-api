import { NextFunction, Request, Response } from "express";
import Joi from "joi";

export enum Segments {
  PARAMS = 'params',
  BODY = 'body',
  QUERY = 'query',
  FILES = 'files'
}

export type RequestValidatorSchema = { [key in Segments]: Joi.Schema };

export default function requestValidator(schema: Partial<RequestValidatorSchema>) {
  return async (request: Request, response: Response, next: NextFunction) => {
    try {
      for (const segment of Object.keys(schema) as Segments[]) {
        const validatorSchema = schema[segment];

        if (!validatorSchema) {
          continue;
        }

        let value: unknown;

        switch (segment) {
          case Segments.PARAMS:
            value = request.params;
            break;
          case Segments.BODY:
            value = request.body;
            break;
          case Segments.QUERY:
            value = request.query;
            break;
          case Segments.FILES:
            value = (request as Request & { files?: unknown }).files;
            break;
        }

        const result = await validatorSchema.validateAsync(value, {
          abortEarly: false,
          allowUnknown: true
        });

        switch (segment) {
          case Segments.PARAMS:
            request.params = result;
            break;
          case Segments.BODY:
            request.body = result;
            break;
          case Segments.QUERY:
            Object.defineProperty(request, "query", {
              value: result,
              writable: true,
              configurable: true,
              enumerable: true
            });
            break;
          case Segments.FILES:
            (request as Request & { files?: unknown }).files = result;
            break;
        }
      }

      return next();
    } catch (error) {
      if (Joi.isError(error)) {
        const message = error.details[0]?.message || error.message;
        return response.status(400).json({ message, error: message });
      }
      return next(error);
    }
  };
}