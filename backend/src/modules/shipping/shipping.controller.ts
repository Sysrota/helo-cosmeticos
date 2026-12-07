import {
  Request,
  Response,
} from "express";

import {
  calculateCartShipping,
  calculateProductShipping,
  calculateShipping,
  findAddressByCep,
} from "./shipping.service.js";

export async function findAddressByCepController(
  req: Request,
  res: Response
) {

  try {

    const address =
      await findAddressByCep(
        String(req.params.cep || "")
      );

    return res.json(
      address
    );

  } catch (error) {

    return res.status(400).json({
      error:
        error instanceof Error
          ? error.message
          : "Erro ao buscar CEP",
    });
  }
}

export async function calculateShippingController(
  req: Request,
  res: Response
) {

  try {

    const {
      cep,
      order_id,
      all_options,
    } = req.body;

    const shipping =
      await calculateShipping({
        cep,
        order_id,
        allOptions:
          Boolean(all_options),
      });

    return res.json(
      shipping
    );

  } catch (error) {

    return res.status(400).json({
      error:
        error instanceof Error
          ? error.message
          : "Erro no cálculo",
    });
  }
}

export async function calculateProductShippingController(
  req: Request,
  res: Response
) {

  try {

    const {
      cep,
      product_id,
      quantity,
      all_options,
    } = req.body;

    const shipping =
      await calculateProductShipping({
        cep:
          String(cep || ""),
        product_id:
          Number(product_id),
        quantity:
          Number(quantity || 1),
        allOptions:
          Boolean(all_options),
      });

    return res.json(
      shipping
    );

  } catch (error) {

    return res.status(400).json({
      error:
        error instanceof Error
          ? error.message
          : "Erro no cálculo",
    });
  }
}

export async function calculateCartShippingController(req: Request, res: Response) {
  try {
    return res.json(await calculateCartShipping({ cep: String(req.body.cep || ""), items: req.body.items, allOptions: Boolean(req.body.all_options) }));
  } catch (error) {
    return res.status(400).json({ error: error instanceof Error ? error.message : "Não foi possível simular a entrega." });
  }
}
