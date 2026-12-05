from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Product(Base):
    __tablename__ = "products"

    sku: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    name_ur: Mapped[str] = mapped_column(String(200), default="")
    aliases_json: Mapped[str] = mapped_column(Text, default="[]")
    category: Mapped[str] = mapped_column(String(80), default="general")
    substitute_group: Mapped[str] = mapped_column(String(80), default="")
    unit: Mapped[str] = mapped_column(String(32), default="kg")
    price_paisa: Mapped[int] = mapped_column(Integer, nullable=False)
    bulk_min_milli: Mapped[int | None] = mapped_column(Integer, nullable=True)
    bulk_price_paisa: Mapped[int | None] = mapped_column(Integer, nullable=True)
    bulk_rule_text: Mapped[str] = mapped_column(String(120), default="")
    loose_price_paisa: Mapped[int | None] = mapped_column(Integer, nullable=True)
    stock_milli: Mapped[int] = mapped_column(Integer, default=0)
    reorder_milli: Mapped[int] = mapped_column(Integer, default=10000)
    max_household_milli: Mapped[int | None] = mapped_column(Integer, nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)

    __table_args__ = (CheckConstraint("stock_milli >= 0", name="ck_stock_non_negative"),)


class PriceHistory(Base):
    __tablename__ = "price_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    sku: Mapped[str] = mapped_column(ForeignKey("products.sku"), nullable=False, index=True)
    price_paisa: Mapped[int] = mapped_column(Integer, nullable=False)
    bulk_min_milli: Mapped[int | None] = mapped_column(Integer, nullable=True)
    bulk_price_paisa: Mapped[int | None] = mapped_column(Integer, nullable=True)
    effective_from: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Customer(Base):
    __tablename__ = "customers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    phone: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(160), default="Walk-in Customer")
    type: Mapped[str] = mapped_column(String(32), default="household")  # household | wholesale
    preferred_lang: Mapped[str] = mapped_column(String(16), default="mixed")
    credit_limit_paisa: Mapped[int] = mapped_column(Integer, default=0)
    opening_balance_paisa: Mapped[int] = mapped_column(Integer, default=0)
    has_whatsapp: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Order(Base):
    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("customers.id"), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(32), default="needs_clarification", index=True)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    payment: Mapped[str] = mapped_column(String(16), default="credit")  # cash | credit
    delivery_date: Mapped[str] = mapped_column(String(64), default="today")
    version: Mapped[int] = mapped_column(Integer, default=1)
    subtotal_paisa: Mapped[int] = mapped_column(Integer, default=0)
    discount_paisa: Mapped[int] = mapped_column(Integer, default=0)
    total_paisa: Mapped[int] = mapped_column(Integer, default=0)
    whatsapp_confirmation: Mapped[str | None] = mapped_column(Text, nullable=True)
    diff_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    customer: Mapped[Customer] = relationship("Customer")
    lines: Mapped[list["OrderLine"]] = relationship(
        "OrderLine", back_populates="order", cascade="all, delete-orphan"
    )


class OrderLine(Base):
    __tablename__ = "order_lines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), nullable=False, index=True)
    sku: Mapped[str] = mapped_column(ForeignKey("products.sku"), nullable=False)
    name_en: Mapped[str] = mapped_column(String(200), default="")
    name_ur: Mapped[str] = mapped_column(String(200), default="")
    qty_milli: Mapped[int] = mapped_column(Integer, nullable=False)
    unit: Mapped[str] = mapped_column(String(32), default="kg")
    unit_price_paisa: Mapped[int] = mapped_column(Integer, nullable=False)
    price_snapshot_paisa: Mapped[int] = mapped_column(Integer, nullable=False)
    bulk_min_snapshot: Mapped[int | None] = mapped_column(Integer, nullable=True)
    bulk_price_snapshot: Mapped[int | None] = mapped_column(Integer, nullable=True)
    loose_price_snapshot: Mapped[int | None] = mapped_column(Integer, nullable=True)
    line_total_paisa: Mapped[int] = mapped_column(Integer, nullable=False)
    tier_note: Mapped[str | None] = mapped_column(String(120), nullable=True)
    substituted_from: Mapped[str | None] = mapped_column(String(64), nullable=True)
    raw_phrase: Mapped[str] = mapped_column(String(240), default="")
    brand: Mapped[str | None] = mapped_column(String(120), nullable=True)
    confidence: Mapped[float] = mapped_column(Float, default=1.0)
    change_kind: Mapped[str] = mapped_column(String(16), default="none")  # none|added|changed|removed
    old_qty_milli: Mapped[int | None] = mapped_column(Integer, nullable=True)
    old_line_total_paisa: Mapped[int | None] = mapped_column(Integer, nullable=True)
    removed: Mapped[bool] = mapped_column(Boolean, default=False)

    order: Mapped[Order] = relationship("Order", back_populates="lines")


class OrderVersion(Base):
    __tablename__ = "order_versions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), nullable=False, index=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    snapshot_json: Mapped[str] = mapped_column(Text, nullable=False)
    diff_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    __table_args__ = (UniqueConstraint("order_id", "version", name="uq_order_version"),)


class Message(Base):
    __tablename__ = "messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("customers.id"), nullable=False, index=True)
    direction: Mapped[str] = mapped_column(String(16), nullable=False)  # inbound | outbound
    kind: Mapped[str] = mapped_column(String(16), default="text")  # text | audio | image
    text: Mapped[str | None] = mapped_column(Text, nullable=True)
    transcript: Mapped[str | None] = mapped_column(Text, nullable=True)
    media_path: Mapped[str | None] = mapped_column(String(300), nullable=True)
    audio_duration_sec: Mapped[float | None] = mapped_column(Float, nullable=True)
    extracted_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    reply_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    order_id: Mapped[int | None] = mapped_column(ForeignKey("orders.id"), nullable=True)
    flags_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    trace_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    content_hash: Mapped[str | None] = mapped_column(String(128), nullable=True, index=True)
    canonical_lines_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    client_id: Mapped[str | None] = mapped_column(String(128), unique=True, nullable=True)
    sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class Conversation(Base):
    __tablename__ = "conversations"

    customer_id: Mapped[int] = mapped_column(ForeignKey("customers.id"), primary_key=True)
    draft_order_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    state: Mapped[str] = mapped_column(String(32), default="idle")
    open_question_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    pending_questions_json: Mapped[str] = mapped_column(Text, default="[]")
    pending_draft_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Decision(Base):
    __tablename__ = "decisions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    type: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="pending", index=True)
    order_id: Mapped[int | None] = mapped_column(ForeignKey("orders.id"), nullable=True)
    customer_id: Mapped[int | None] = mapped_column(ForeignKey("customers.id"), nullable=True)
    message_id: Mapped[int | None] = mapped_column(ForeignKey("messages.id"), nullable=True)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    values_json: Mapped[str] = mapped_column(Text, default="{}")
    message_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    media_path: Mapped[str | None] = mapped_column(String(300), nullable=True)
    suggested_skus_json: Mapped[str] = mapped_column(Text, default="[]")
    resolution_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class AliasOverride(Base):
    __tablename__ = "alias_overrides"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    customer_id: Mapped[int | None] = mapped_column(ForeignKey("customers.id"), nullable=True, index=True)
    phrase_norm: Mapped[str] = mapped_column(String(200), nullable=False)
    sku: Mapped[str] = mapped_column(ForeignKey("products.sku"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    __table_args__ = (UniqueConstraint("customer_id", "phrase_norm", name="uq_alias_override"),)


class StockMovement(Base):
    __tablename__ = "stock_movements"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    sku: Mapped[str] = mapped_column(ForeignKey("products.sku"), nullable=False, index=True)
    delta_milli: Mapped[int] = mapped_column(Integer, nullable=False)
    reason: Mapped[str] = mapped_column(String(120), nullable=False)
    order_id: Mapped[int | None] = mapped_column(ForeignKey("orders.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class LedgerEntry(Base):
    __tablename__ = "ledger"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("customers.id"), nullable=False, index=True)
    order_id: Mapped[int | None] = mapped_column(ForeignKey("orders.id"), nullable=True)
    debit_paisa: Mapped[int] = mapped_column(Integer, default=0)
    credit_paisa: Mapped[int] = mapped_column(Integer, default=0)
    balance_after_paisa: Mapped[int] = mapped_column(Integer, nullable=False)
    note: Mapped[str] = mapped_column(String(240), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class TraceLog(Base):
    __tablename__ = "traces"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    message_id: Mapped[int] = mapped_column(ForeignKey("messages.id"), nullable=False, index=True)
    phone: Mapped[str] = mapped_column(String(32), default="")
    kind: Mapped[str] = mapped_column(String(16), default="text")
    raw_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    detected_language: Mapped[str | None] = mapped_column(String(32), nullable=True)
    extracted_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    flags_json: Mapped[str] = mapped_column(Text, default="[]")
    total_ms: Mapped[int] = mapped_column(Integer, default=0)
    total_tokens_in: Mapped[int | None] = mapped_column(Integer, nullable=True)
    total_tokens_out: Mapped[int | None] = mapped_column(Integer, nullable=True)
    steps_json: Mapped[str] = mapped_column(Text, default="[]")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
