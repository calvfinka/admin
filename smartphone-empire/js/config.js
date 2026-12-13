// Konfigurasi panel Smartphone Empire. Kunci publishable aman di frontend; hak admin dicek server (public.is_admin).
export const CFG = {
  url: 'https://heewdzpvcrpbcczgzyhu.supabase.co',
  key: 'sb_publishable_Kly8uLm5Gb_Vtvu4AkZLUw_--RuQAsk',
  schema: 'public',
  site: 'https://smartphone-empire.my.id',
  turnstileKey: '0x4AAAAAAGr_efdHY7SlRgHS',
  adminCheckRpc: 'is_admin',
  authStorageKey: 'se-admin-auth',
  pageSize: 50,
  rpc: {
    profiles: 'admin_get_all_profiles',
    pendingPayments: 'get_pending_payments',
    approvePayment: 'admin_approve_payment',   // args: { p_order_id }
    setSilicon: 'admin_set_silicon',           // args: { p_user_id, p_amount }
    sendMessage: 'admin_send_message',         // args: { p_user_id, p_title, p_body }
    broadcast: 'admin_broadcast_message',      // args: { p_title, p_body }
    listMessages: 'admin_list_messages',       // args: { p_limit }
    listReports: 'admin_list_reports'          // args: { p_limit }  (laporan DM antar pemain)
  },
  tables: { wallets: 'silicon_wallets', ledger: 'silicon_ledger' },
  quickTables: ['profiles', 'silicon_wallets', 'silicon_ledger'],
  playerCols: ['public_id', 'display_name', 'company_name', 'email', 'silicon', 'silicon_balance', 'stat_revenue', 'created_at'],
  paymentCols: ['order_id', 'id', 'user_id', 'package_id', 'amount', 'sil_amount', 'status', 'created_at'],
  ledgerCols: ['created_at', 'delta', 'reason', 'balance']
};
