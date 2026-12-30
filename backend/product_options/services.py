from django.db import IntegrityError, transaction
from .repositories import ProductOptionRepository, OptionValueRepository
from .selectors import ProductOptionSelector, OptionValueSelector
from common.exceptions import BusinessException


def _schedule_catalog_cache_purge() -> None:
    def _purge() -> None:
        from products.services import ProductService
        ProductService._purge_product_view_caches()

    transaction.on_commit(_purge)


def _sync_product_option_metadata(product_id, renamed_color: tuple[str, str] | None = None) -> None:
    from products.services import ProductService
    ProductService.sync_option_metadata(product_id, renamed_color=renamed_color)


class ProductOptionService:
    def create_option(self, product_id: str, data: dict) -> dict:
        name = data["name"]
        order = data.get("display_order", 0)
        with transaction.atomic():
            try:
                option = ProductOptionRepository.create_option(product_id, name, order)
            except BusinessException:
                raise
            except IntegrityError:
                raise BusinessException(
                    f"Option '{str(name).strip()}' already exists for this product."
                )
            _schedule_catalog_cache_purge()
        return self._serialize_option(option)

    def update_option(self, option_id: str, data: dict) -> dict:
        option = ProductOptionSelector.get_option_by_id(option_id)
        if not option:
            raise BusinessException("Option not found.")
        with transaction.atomic():
            try:
                updated = ProductOptionRepository.update_option(option, **data)
            except BusinessException:
                raise
            except IntegrityError:
                raise BusinessException("Option with this name already exists.")
            _sync_product_option_metadata(updated.product_id)
            _schedule_catalog_cache_purge()
        return self._serialize_option(updated)

    def delete_option(self, option_id: str) -> dict:
        option = ProductOptionSelector.get_option_by_id(option_id)
        if not option:
            raise BusinessException("Option not found.")
        with transaction.atomic():
            product_id = option.product_id
            ProductOptionRepository.delete_option(option)
            _sync_product_option_metadata(product_id)
            _schedule_catalog_cache_purge()
        return {"message": f"Option '{option.name}' deleted."}

    def _serialize_option(self, option) -> dict:
        return {
            "id": str(option.id),
            "product_id": str(option.product_id),
            "name": option.name,
            "display_order": option.display_order,
        }


class OptionValueService:
    def create_value(self, option_id: str, data: dict) -> dict:
        option = ProductOptionSelector.get_option_by_id(option_id)
        if not option:
            raise BusinessException("Option not found.")
        value = data["value"]
        order = data.get("display_order", 0)
        with transaction.atomic():
            try:
                obj = OptionValueRepository.create_value(option, value, order)
            except BusinessException:
                raise
            except IntegrityError:
                raise BusinessException("This value already exists for the option.")
            _sync_product_option_metadata(option.product_id)
            _schedule_catalog_cache_purge()
        return self._serialize_value(obj)

    def update_value(self, value_id: str, data: dict) -> dict:
        obj = OptionValueSelector.get_value_by_id(value_id)
        if not obj:
            raise BusinessException("Option value not found.")
        old_value = str(obj.value or "").strip()
        option_name = str(obj.option.name or "").strip().lower()
        with transaction.atomic():
            try:
                updated = OptionValueRepository.update_value(obj, **data)
            except BusinessException:
                raise
            except IntegrityError:
                raise BusinessException("This value already exists for the option.")
            new_value = str(updated.value or "").strip()
            renamed_color = (
                (old_value, new_value)
                if option_name in {"رنگ", "color"} and old_value != new_value
                else None
            )
            _sync_product_option_metadata(updated.option.product_id, renamed_color=renamed_color)
            _schedule_catalog_cache_purge()
        return self._serialize_value(updated)

    def delete_value(self, value_id: str) -> dict:
        obj = OptionValueSelector.get_value_by_id(value_id)
        if not obj:
            raise BusinessException("Option value not found.")
        with transaction.atomic():
            product_id = obj.option.product_id
            OptionValueRepository.delete_value(obj)
            _sync_product_option_metadata(product_id)
            _schedule_catalog_cache_purge()
        return {"message": f"Value '{obj.value}' deleted."}

    def _serialize_value(self, value) -> dict:
        return {
            "id": str(value.id),
            "option_id": str(value.option_id),
            "value": value.value,
            "display_order": value.display_order,
        }
