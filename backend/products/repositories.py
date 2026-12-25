from .models import Product, ProductSetItem
from common.exceptions import BusinessException


class ProductRepository:
    @staticmethod
    def create_product(**validated_data) -> Product:
        return Product.objects.create(**validated_data)

    @staticmethod
    def update_product(product: Product, **fields) -> Product:
        allowed = {
            "title",
            "slug",
            "description",
            "category",
            "status",
            "weight",
            "seo_metadata",
            "metadata",
        }
        for key, value in fields.items():
            if key in allowed:
                setattr(product, key, value)
        product.save()
        return product

    @staticmethod
    def soft_delete_product(product: Product):
        product.delete()  # uses inherited soft delete


class ProductSetItemRepository:
    @staticmethod
    def list_for_product(product_id):
        return list(
            ProductSetItem.objects.filter(product_id=product_id).order_by(
                "sort_order", "created_at"
            )
        )

    @staticmethod
    def count_for_product(product_id) -> int:
        return ProductSetItem.objects.filter(product_id=product_id).count()

    @staticmethod
    def max_sort_order(product_id):
        from django.db.models import Max

        return ProductSetItem.objects.filter(product_id=product_id).aggregate(
            value=Max("sort_order")
        )["value"]

    @staticmethod
    def get_pair(product_id, linked_product_id):
        return ProductSetItem.objects.filter(
            product_id=product_id, linked_product_id=linked_product_id
        ).first()

    @staticmethod
    def create_pair(product_id, linked_product_id, sort_order: int):
        return ProductSetItem.objects.create(
            product_id=product_id,
            linked_product_id=linked_product_id,
            sort_order=sort_order,
        )

    @staticmethod
    def update_sort_order(item: ProductSetItem, sort_order: int):
        item.sort_order = sort_order
        item.save(update_fields=["sort_order", "updated_at"])
        return item

    @staticmethod
    def delete_pair(product_id, linked_product_id) -> int:
        deleted, _ = ProductSetItem.objects.filter(
            product_id=product_id, linked_product_id=linked_product_id
        ).delete()
        return deleted
