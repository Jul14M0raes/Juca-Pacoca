-- Gasto ligado a uma assinatura: é o pagamento dela naquele mês.
-- Chave composta com user_id: só dá para ligar a uma assinatura da própria dona.
alter table subscriptions add constraint subscriptions_id_user unique (id, user_id);
alter table expenses add column subscription_id uuid;
alter table expenses add constraint expenses_subscription_fk
  foreign key (subscription_id, user_id) references subscriptions (id, user_id) on delete set null (subscription_id);
