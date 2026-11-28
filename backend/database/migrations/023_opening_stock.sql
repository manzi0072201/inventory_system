alter table stock_balances add column if not exists opening_stock integer not null default 0;

update stock_balances b
set opening_stock = coalesce(
  (
    select
      sm.balance_after - case when sm.quantity_delta < 0 then sm.quantity_delta else 0 end
    from stock_movements sm
    where sm.product_id = b.product_id
      and sm.warehouse_id = b.warehouse_id
    order by sm.created_at asc, sm.id asc
    limit 1
  ),
  b.quantity_on_hand
);

alter table stock_balances drop constraint if exists stock_balances_opening_stock_check;
alter table stock_balances add constraint stock_balances_opening_stock_check check (opening_stock >= 0);
